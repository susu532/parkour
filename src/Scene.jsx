import React, { useRef, useEffect, useState } from 'react'
import { Canvas, useFrame, useThree, extend } from '@react-three/fiber'
import { Html, Sparkles, Stars } from '@react-three/drei'
import * as THREE from 'three'
import Player from './Player'
import PlayerModel from './PlayerModel'
import useStore from './store'
import { createWorld, stepWorld, getWorld } from './physics'
import * as CANNON from 'cannon-es'
import { useSpring, a } from '@react-spring/three'

// Small Parkour placeholder - replace with real widget/SDK integration
export function openParkourPlaceholder() {
  // In a real integration you'd open Parkour's SDK or widget here.
  // Keep this lightweight for the demo.
  window.alert('Open Parkour (placeholder)')
}

function Platform({ position = [0, 0, 0], size = [4, 0.5, 2], color = '#6b8e23' }) {
  return (
    <mesh position={position} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
}

function CameraController({ targetRef }) {
  const { camera } = useThree()
  const orbit = useRef({
    azimuth: 0,
    polar: Math.PI / 4,
    distance: 8,
    targetDistance: 8,
    dragging: false,
    lastX: 0,
    lastY: 0,
  })

  useEffect(() => {
    const onPointerDown = (e) => {
      if (e.button !== 0) return
      orbit.current.dragging = true
      orbit.current.lastX = e.clientX
      orbit.current.lastY = e.clientY
    }
    const onPointerUp = () => {
      orbit.current.dragging = false
    }
    const onPointerMove = (e) => {
      if (!orbit.current.dragging) return
      const dx = e.clientX - orbit.current.lastX
      const dy = e.clientY - orbit.current.lastY
      orbit.current.lastX = e.clientX
      orbit.current.lastY = e.clientY
      orbit.current.azimuth -= dx * 0.01
      orbit.current.polar -= dy * 0.01
      orbit.current.polar = Math.max(0.2, Math.min(Math.PI / 2, orbit.current.polar))
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointermove', onPointerMove)
    // Wheel -> zoom
    const onWheel = (e) => {
      // Normalize wheel delta (deltaY direction: positive = scroll down = zoom out)
      const delta = e.deltaY
      const zoomSensitivity = 0.025 // tweakable sensitivity
      const minDistance = 3
      const maxDistance = 18
      const current = orbit.current
      current.targetDistance = THREE.MathUtils.clamp(current.targetDistance + delta * zoomSensitivity, minDistance, maxDistance)
    }
    window.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('wheel', onWheel)
    }
  }, [])

  useFrame(() => {
    const p = (targetRef.current && targetRef.current.position) || { x: 0, y: 0, z: 0 }
    const { azimuth, polar } = orbit.current
    // Smoothly approach target distance for easing
    orbit.current.distance = THREE.MathUtils.lerp(orbit.current.distance, orbit.current.targetDistance ?? orbit.current.distance, 0.12)
    const distance = orbit.current.distance
    const x = p.x + distance * Math.sin(polar) * Math.sin(azimuth)
    const y = p.y + distance * Math.cos(polar) + 2.2
    const z = p.z + distance * Math.sin(polar) * Math.cos(azimuth)
    camera.position.lerp(new THREE.Vector3(x, y, z), 0.15)
    camera.lookAt(p.x, p.y + 1, p.z)
  })
  return null
}

function Door({ position = [16, 1, 0], open = false }) {
  // Door slides up when open
  return (
    <mesh position={[position[0], position[1] + (open ? 2 : 0), position[2]]} castShadow>
      <boxGeometry args={[1, 3, 0.2]} />
      <meshStandardMaterial color={open ? '#8f8' : '#444'} />
    </mesh>
  )
}

function Button({ position = [14, 0.5, 0], onPress }) {
  const [pressed, setPressed] = useState(false)
  const [showSparkles, setShowSparkles] = useState(false)
  const { scale, color } = useSpring({ 
    scale: pressed ? 1.3 : 1, 
    color: pressed ? '#f06292' : '#ffb6d5',
    config: { tension: 300, friction: 10 } 
  })
  
  const handlePress = () => {
    setPressed(true)
    setShowSparkles(true)
    onPress && onPress()
    setTimeout(() => {
      setPressed(false)
      setShowSparkles(false)
    }, 500)
  }
  
  return (
    <group position={position}>
      <a.mesh
        onClick={handlePress}
        castShadow
        scale-x={scale}
        scale-y={scale}
        scale-z={scale}
      >
        <cylinderGeometry args={[0.5, 0.5, 0.2, 32]} />
        <a.meshStandardMaterial color={color} />
      </a.mesh>
      {showSparkles && (
        <Sparkles count={20} scale={2} size={2} speed={0.4} color="#f06292" />
      )}
    </group>
  )
}

function MovingPlatform({ position = [0, 2, -6], size = [3, 0.5, 2], range = 4, speed = 1, platforms, platformIndex }) {
  const meshRef = useRef()
  const [isPlayerOn, setIsPlayerOn] = useState(false)
  
  useFrame(({ clock }) => {
    if (meshRef.current) {
      const newZ = position[2] + Math.sin(clock.getElapsedTime() * speed) * range
      meshRef.current.position.z = newZ
      
      // Update the platform position in the platforms array for collision detection
      if (platforms && platformIndex !== undefined) {
        platforms[platformIndex].position[2] = newZ
      }
    }
  })
  
  return (
    <group>
      <mesh ref={meshRef} position={position} receiveShadow castShadow>
        <boxGeometry args={size} />
        <meshPhysicalMaterial 
          color={isPlayerOn ? "#ff6b9d" : "#bada55"} 
          metalness={0.3}
          roughness={0.4}
          clearcoat={0.5}
        />
      </mesh>
      {isPlayerOn && (
        <Sparkles
          position={[position[0], position[1] + 0.5, position[2]]}
          count={10}
          scale={1.5}
          size={1}
          speed={0.3}
          color="#ff6b9d"
        />
      )}
    </group>
  )
}

function Tree({ position = [10, 0.75, -4] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.75, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.3, 1.5, 12]} />
        <meshStandardMaterial color="#8b5a2b" />
      </mesh>
      <mesh position={[0, 1.7, 0]} castShadow>
        <sphereGeometry args={[0.8, 16, 16]} />
        <meshStandardMaterial color="#228B22" />
      </mesh>
    </group>
  )
}


function Skybox() {
  // Simple color background, can be replaced with textures
  useThree(({ scene }) => {
    scene.background = new THREE.Color('#b3e0ff')
  })
  return null
}

function BlueSky() {
  useThree(({ scene }) => {
    scene.background = null
  })
  return (
    <color attach="background" args={["#87CEEB"]} />
  )
}

function GrassTerrain({ position = [0, -0.05, 0], size = [200, 200] }) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial color="#90EE90" roughness={0.8} />
    </mesh>
  )
}

function Street({ position = [0, -0.04, 0], size = [20, 20] }) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial color="#2C2C2C" roughness={0.9} />
    </mesh>
  )
}

function Sidewalk({ position = [0, -0.03, 0], size = [25, 25] }) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial color="#C0C0C0" roughness={0.8} />
    </mesh>
  )
}

function Building({ position = [0, 0, 0], size = [8, 12, 8], color = "#A0A0A0", windows = true, type = "office" }) {
  return (
    <group position={position}>
      {/* Main building */}
      <mesh position={[0, size[1]/2, 0]} castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshPhysicalMaterial color={color} roughness={0.7} metalness={0.2} />
      </mesh>
      
      {/* Windows */}
      {windows && (
        <>
          {Array.from({ length: Math.floor(size[1]/3) }, (_, i) => (
            <mesh key={i} position={[0, i * 3 - size[1]/2 + 1.5, size[2]/2 + 0.01]}>
              <planeGeometry args={[size[0] * 0.8, 2]} />
              <meshStandardMaterial color="#87CEEB" transparent opacity={0.7} />
            </mesh>
          ))}
        </>
      )}
      
      {/* Building details based on type */}
      {type === "office" && (
        <>
          {/* Rooftop antenna */}
          <mesh position={[0, size[1] + 0.5, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 1, 8]} />
            <meshStandardMaterial color="#404040" />
          </mesh>
          {/* Air conditioning units */}
          <mesh position={[size[0]/3, size[1] + 0.1, size[2]/3]}>
            <boxGeometry args={[1, 0.3, 0.8]} />
            <meshStandardMaterial color="#C0C0C0" />
          </mesh>
        </>
      )}
      
      {type === "residential" && (
        <>
          {/* Chimney */}
          <mesh position={[size[0]/4, size[1] + 0.3, size[2]/4]}>
            <cylinderGeometry args={[0.3, 0.3, 0.6, 8]} />
            <meshStandardMaterial color="#8B4513" />
          </mesh>
          {/* Door */}
          <mesh position={[0, 0.5, size[2]/2 + 0.01]}>
            <planeGeometry args={[1, 2]} />
            <meshStandardMaterial color="#654321" />
          </mesh>
        </>
      )}
      
      {type === "skyscraper" && (
        <>
          {/* Spire */}
          <mesh position={[0, size[1] + 2, 0]}>
            <coneGeometry args={[0.5, 2, 8]} />
            <meshStandardMaterial color="#FFD700" metalness={0.8} />
          </mesh>
          {/* Multiple antennas */}
          <mesh position={[-size[0]/4, size[1] + 1, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 1.5, 6]} />
            <meshStandardMaterial color="#404040" />
          </mesh>
          <mesh position={[size[0]/4, size[1] + 1, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 1.5, 6]} />
            <meshStandardMaterial color="#404040" />
          </mesh>
        </>
      )}
    </group>
  )
}

function Streetlight({ position = [0, 0, 0] }) {
  return (
    <group position={position}>
      {/* Pole */}
      <mesh position={[0, 2, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 4, 8]} />
        <meshStandardMaterial color="#404040" metalness={0.8} />
      </mesh>
      {/* Light */}
      <mesh position={[0, 4.2, 0]} castShadow>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshStandardMaterial color="#FFD700" emissive="#FFD700" emissiveIntensity={0.5} />
      </mesh>
    </group>
  )
}

function Car({ position = [0, 0, 0], color = "#FF0000" }) {
  return (
    <group position={position}>
      {/* Body */}
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[2, 0.6, 4]} />
        <meshStandardMaterial color={color} metalness={0.8} roughness={0.2} />
      </mesh>
      {/* Wheels */}
      <mesh position={[-0.7, 0.1, 1.2]} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.3, 8]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      <mesh position={[0.7, 0.1, 1.2]} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.3, 8]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      <mesh position={[-0.7, 0.1, -1.2]} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.3, 8]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      <mesh position={[0.7, 0.1, -1.2]} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.3, 8]} />
        <meshStandardMaterial color="#222" />
      </mesh>
    </group>
  )
}

function CityTree({ position = [0, 0, 0], type = "oak" }) {
  return (
    <group position={position}>
      {/* Trunk */}
      <mesh position={[0, 1, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.3, 2, 8]} />
        <meshStandardMaterial color="#8B4513" />
      </mesh>
      
      {/* Foliage based on type */}
      {type === "oak" && (
        <>
          <mesh position={[0, 2.5, 0]} castShadow>
            <sphereGeometry args={[1.2, 16, 16]} />
            <meshStandardMaterial color="#228B22" />
          </mesh>
        </>
      )}
      
      {type === "pine" && (
        <>
          <mesh position={[0, 2.2, 0]} castShadow>
            <coneGeometry args={[0.8, 1.5, 8]} />
            <meshStandardMaterial color="#2E8B57" />
          </mesh>
          <mesh position={[0, 3.2, 0]} castShadow>
            <coneGeometry args={[0.6, 1.2, 8]} />
            <meshStandardMaterial color="#2E8B57" />
          </mesh>
          <mesh position={[0, 4.1, 0]} castShadow>
            <coneGeometry args={[0.4, 0.8, 8]} />
            <meshStandardMaterial color="#2E8B57" />
          </mesh>
        </>
      )}
      
      {type === "palm" && (
        <>
          <mesh position={[0, 2.8, 0]} castShadow>
            <sphereGeometry args={[0.3, 8, 8]} />
            <meshStandardMaterial color="#8B4513" />
          </mesh>
          {/* Palm fronds */}
          {[...Array(6)].map((_, i) => (
            <mesh key={i} position={[0, 2.8, 0]} rotation={[0, (i * Math.PI) / 3, 0]}>
              <planeGeometry args={[0.1, 1.5]} />
              <meshStandardMaterial color="#228B22" side={THREE.DoubleSide} />
            </mesh>
          ))}
        </>
      )}
    </group>
  )
}

function Rock({ position = [0, 0.3, 0], scale = 1, type = "boulder" }) {
  return (
    <group position={position} scale={scale}>
      {type === "boulder" && (
        <mesh castShadow receiveShadow>
          <dodecahedronGeometry args={[0.5, 1]} />
          <meshPhysicalMaterial color="#696969" roughness={0.8} metalness={0.1} />
        </mesh>
      )}
      
      {type === "small" && (
        <mesh castShadow receiveShadow>
          <octahedronGeometry args={[0.3, 0]} />
          <meshPhysicalMaterial color="#A9A9A9" roughness={0.7} metalness={0.2} />
        </mesh>
      )}
      
      {type === "flat" && (
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.8, 0.2, 0.6]} />
          <meshPhysicalMaterial color="#778899" roughness={0.9} metalness={0.1} />
        </mesh>
      )}
    </group>
  )
}

function Bush({ position = [0, 0.2, 0], scale = 1 }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <sphereGeometry args={[0.4, 12, 12]} />
        <meshStandardMaterial color="#32CD32" />
      </mesh>
      <mesh position={[0.2, 0.4, 0.1]} castShadow>
        <sphereGeometry args={[0.3, 10, 10]} />
        <meshStandardMaterial color="#228B22" />
      </mesh>
      <mesh position={[-0.2, 0.4, -0.1]} castShadow>
        <sphereGeometry args={[0.3, 10, 10]} />
        <meshStandardMaterial color="#228B22" />
      </mesh>
    </group>
  )
}

function TrashCan({ position = [0, 0, 0] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.3, 0.3, 1, 8]} />
        <meshStandardMaterial color="#404040" metalness={0.6} />
      </mesh>
    </group>
  )
}

function Bench({ position = [0, 0, 0] }) {
  return (
    <group position={position}>
      {/* Seat */}
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[2, 0.1, 0.5]} />
        <meshStandardMaterial color="#8B4513" />
      </mesh>
      {/* Back */}
      <mesh position={[0, 0.6, -0.2]} castShadow>
        <boxGeometry args={[2, 0.6, 0.1]} />
        <meshStandardMaterial color="#8B4513" />
      </mesh>
      {/* Legs */}
      <mesh position={[-0.8, 0.15, 0]} castShadow>
        <boxGeometry args={[0.1, 0.3, 0.1]} />
        <meshStandardMaterial color="#8B4513" />
      </mesh>
      <mesh position={[0.8, 0.15, 0]} castShadow>
        <boxGeometry args={[0.1, 0.3, 0.1]} />
        <meshStandardMaterial color="#8B4513" />
      </mesh>
    </group>
  )
}

function PinkFlower({ position = [0, 0.1, 0], scale = 1, color = "#f06292" }) {
  return (
    <group position={position} scale={scale}>
      {/* Stem */}
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.3, 8]} />
        <meshStandardMaterial color="#a5d6a7" />
      </mesh>
      {/* Petals */}
      {[...Array(6)].map((_, i) => (
        <mesh key={i} position={[Math.cos(i * Math.PI/3) * 0.13, 0.32, Math.sin(i * Math.PI/3) * 0.13]}>
          <sphereGeometry args={[0.07, 8, 8]} />
          <meshStandardMaterial color={color} />
        </mesh>
      ))}
      {/* Center */}
      <mesh position={[0, 0.32, 0]}>
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshStandardMaterial color="#fff59d" />
      </mesh>
    </group>
  )
}

function PinkHeart({ position = [0, 0.2, 0], scale = 1, color = "#f06292" }) {
  // Heart shape using two spheres and a cone
  return (
    <group position={position} scale={scale}>
      <mesh position={[-0.07, 0.22, 0]}>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0.07, 0.22, 0]}>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh rotation={[Math.PI, 0, Math.PI/4]} position={[0, 0.13, 0]}>
        <coneGeometry args={[0.13, 0.18, 16]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  )
}

export default function Scene() {
  const playerRef = useRef()
  const [hasModel, setHasModel] = useState(false)
  const coins = useStore((s) => s.coins)
  const lives = useStore((s) => s.lives)
  const level = useStore((s) => s.level)
  const resetGame = useStore((s) => s.resetGame)
  const nextLevel = useStore((s) => s.nextLevel)
  // Door state
  const [doorOpen, setDoorOpen] = useState(false)

  // simple platforms for the level
  const platforms = [
    { position: [0, 0, 0], size: [10, 0.5, 6] },
    { position: [6, 1.5, 0], size: [4, 0.5, 2] },
    { position: [-6, 2.8, 0], size: [3.5, 0.5, 2] },
    { position: [12, 0.8, 0], size: [4, 0.5, 2] },
    { position: [0, 2, -6], size: [3, 0.5, 2], isMoving: true, range: 4, speed: 1 }, // Moving platform
  ]

  // obstacles for collision detection
  const obstacles = [
    // Major Buildings - Downtown
    { position: [-25, 0, -15], size: [8, 20, 8] },
    { position: [-25, 0, 15], size: [6, 18, 6] },
    { position: [25, 0, -15], size: [10, 22, 8] },
    { position: [25, 0, 15], size: [8, 16, 8] },
    { position: [0, 0, -30], size: [12, 25, 10] },
    { position: [0, 0, 30], size: [10, 20, 10] },
    
    // Residential Houses
    { position: [-40, 0, -20], size: [4, 6, 4] },
    { position: [-40, 0, -10], size: [4, 6, 4] },
    { position: [-40, 0, 0], size: [4, 6, 4] },
    { position: [-40, 0, 10], size: [4, 6, 4] },
    { position: [-40, 0, 20], size: [4, 6, 4] },
    { position: [40, 0, -20], size: [4, 6, 4] },
    { position: [40, 0, -10], size: [4, 6, 4] },
    { position: [40, 0, 0], size: [4, 6, 4] },
    { position: [40, 0, 10], size: [4, 6, 4] },
    { position: [40, 0, 20], size: [4, 6, 4] },
    { position: [-20, 0, -40], size: [4, 6, 4] },
    { position: [-10, 0, -40], size: [4, 6, 4] },
    { position: [0, 0, -40], size: [4, 6, 4] },
    { position: [10, 0, -40], size: [4, 6, 4] },
    { position: [20, 0, -40], size: [4, 6, 4] },
    { position: [-20, 0, 40], size: [4, 6, 4] },
    { position: [-10, 0, 40], size: [4, 6, 4] },
    { position: [0, 0, 40], size: [4, 6, 4] },
    { position: [10, 0, 40], size: [4, 6, 4] },
    { position: [20, 0, 40], size: [4, 6, 4] },
    
    // Additional Commercial Buildings
    { position: [-15, 0, -25], size: [6, 12, 6] },
    { position: [15, 0, -25], size: [6, 14, 6] },
    { position: [-15, 0, 25], size: [6, 10, 6] },
    { position: [15, 0, 25], size: [6, 16, 6] },
    
    // Cars
    { position: [-18, 0, 0], size: [2, 1, 4] },
    { position: [-8, 0, 0], size: [2, 1, 4] },
    { position: [8, 0, 0], size: [2, 1, 4] },
    { position: [18, 0, 0], size: [2, 1, 4] },
    { position: [0, 0, -18], size: [4, 1, 2] },
    { position: [0, 0, -8], size: [4, 1, 2] },
    { position: [0, 0, 8], size: [4, 1, 2] },
    { position: [0, 0, 18], size: [4, 1, 2] },
    { position: [-15, 0, -15], size: [2, 1, 4] },
    { position: [15, 0, -15], size: [2, 1, 4] },
    { position: [-15, 0, 15], size: [2, 1, 4] },
    { position: [15, 0, 15], size: [2, 1, 4] },
    { position: [-25, 0, 0], size: [2, 1, 4] },
    { position: [25, 0, 0], size: [2, 1, 4] },
    { position: [0, 0, -25], size: [4, 1, 2] },
    { position: [0, 0, 25], size: [4, 1, 2] },
    
    // Trees (collision with trunk only)
    { position: [-10, 0, -5], size: [0.4, 2, 0.4] },
    { position: [10, 0, -5], size: [0.4, 2, 0.4] },
    { position: [-10, 0, 5], size: [0.4, 2, 0.4] },
    { position: [10, 0, 5], size: [0.4, 2, 0.4] },
    { position: [-30, 0, -10], size: [0.4, 2, 0.4] },
    { position: [30, 0, -10], size: [0.4, 2, 0.4] },
    { position: [-30, 0, 10], size: [0.4, 2, 0.4] },
    { position: [30, 0, 10], size: [0.4, 2, 0.4] },
    { position: [-5, 0, -35], size: [0.4, 2, 0.4] },
    { position: [5, 0, -35], size: [0.4, 2, 0.4] },
    { position: [-5, 0, 35], size: [0.4, 2, 0.4] },
    { position: [5, 0, 35], size: [0.4, 2, 0.4] },
    { position: [-35, 0, -5], size: [0.4, 2, 0.4] },
    { position: [35, 0, -5], size: [0.4, 2, 0.4] },
    { position: [-35, 0, 5], size: [0.4, 2, 0.4] },
    { position: [35, 0, 5], size: [0.4, 2, 0.4] },
    { position: [-20, 0, -20], size: [0.4, 2, 0.4] },
    { position: [20, 0, -20], size: [0.4, 2, 0.4] },
    { position: [-20, 0, 20], size: [0.4, 2, 0.4] },
    { position: [20, 0, 20], size: [0.4, 2, 0.4] },
    { position: [0, 0, -15], size: [0.4, 2, 0.4] },
    { position: [0, 0, 15], size: [0.4, 2, 0.4] },
    { position: [-15, 0, 0], size: [0.4, 2, 0.4] },
    { position: [15, 0, 0], size: [0.4, 2, 0.4] },
    
    // Streetlights
    { position: [-20, 0, 0], size: [0.2, 4, 0.2] },
    { position: [-10, 0, 0], size: [0.2, 4, 0.2] },
    { position: [0, 0, 0], size: [0.2, 4, 0.2] },
    { position: [10, 0, 0], size: [0.2, 4, 0.2] },
    { position: [20, 0, 0], size: [0.2, 4, 0.2] },
    { position: [0, 0, -20], size: [0.2, 4, 0.2] },
    { position: [0, 0, -10], size: [0.2, 4, 0.2] },
    { position: [0, 0, 10], size: [0.2, 4, 0.2] },
    { position: [0, 0, 20], size: [0.2, 4, 0.2] },
    { position: [-20, 0, -20], size: [0.2, 4, 0.2] },
    { position: [-20, 0, 20], size: [0.2, 4, 0.2] },
    { position: [20, 0, -20], size: [0.2, 4, 0.2] },
    { position: [20, 0, 20], size: [0.2, 4, 0.2] },
    
    // Urban details
    { position: [-3, 0, 3], size: [0.8, 1, 0.8] }, // TrashCan
    { position: [3, 0, -3], size: [0.8, 1, 0.8] },
    { position: [-15, 0, 5], size: [0.8, 1, 0.8] },
    { position: [15, 0, -5], size: [0.8, 1, 0.8] },
    { position: [-5, 0, -15], size: [0.8, 1, 0.8] },
    { position: [5, 0, 15], size: [0.8, 1, 0.8] },
    { position: [-25, 0, 0], size: [0.8, 1, 0.8] },
    { position: [25, 0, 0], size: [0.8, 1, 0.8] },
    
    { position: [-6, 0, 0], size: [2, 0.5, 0.5] }, // Bench
    { position: [6, 0, 0], size: [2, 0.5, 0.5] },
    { position: [-20, 0, -10], size: [2, 0.5, 0.5] },
    { position: [20, 0, 10], size: [2, 0.5, 0.5] },
    { position: [-10, 0, -20], size: [2, 0.5, 0.5] },
    { position: [10, 0, 20], size: [2, 0.5, 0.5] },
    { position: [0, 0, -30], size: [2, 0.5, 0.5] },
    { position: [0, 0, 30], size: [2, 0.5, 0.5] },
  ]

  // check for model availability once on mount
  useEffect(() => {
    let mounted = true
    const check = async () => {
      try {
        const res = await fetch('/models/player.glb', { method: 'HEAD' })
        if (mounted && res.ok) setHasModel(true)
      } catch (e) {
        // ignore — model missing
      }
    }
    check()
    // create physics world and platform bodies
    const world = createWorld()
    // add ground plane
    const groundMat = new CANNON.Material('ground')
    const groundBody = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() })
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
    world.addBody(groundBody)
    // add platform bodies
    platforms.forEach((p) => {
      const shape = new CANNON.Box(new CANNON.Vec3(p.size[0] / 2, p.size[1] / 2, p.size[2] / 2))
      const body = new CANNON.Body({ mass: 0, shape })
      body.position.set(p.position[0], p.position[1], p.position[2])
      world.addBody(body)
    })
    return () => (mounted = false)
  }, [])

  return (
    <Canvas shadows camera={{ position: [0, 3, 8], fov: 60 }}>
      <BlueSky />
      <fog attach="fog" args={[0x87CEEB, 50, 200]} />
      <ambientLight intensity={0.6} color="#FFFFFF" />
      <directionalLight position={[10, 50, 10]} intensity={1.5} color="#FFFFFF" castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
      <pointLight position={[0, 10, 0]} intensity={0.3} color="#FFD700" />
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
      
      {/* Ground and terrain */}
      <GrassTerrain position={[0, -0.05, 0]} size={[200, 200]} />
      <Street position={[0, -0.04, 0]} size={[20, 20]} />
      <Sidewalk position={[0, -0.03, 0]} size={[25, 25]} />
      
      {/* Major Buildings - Downtown */}
      <Building position={[-25, 0, -15]} size={[8, 20, 8]} color="#A0A0A0" type="skyscraper" />
      <Building position={[-25, 0, 15]} size={[6, 18, 6]} color="#B0B0B0" type="office" />
      <Building position={[25, 0, -15]} size={[10, 22, 8]} color="#909090" type="skyscraper" />
      <Building position={[25, 0, 15]} size={[8, 16, 8]} color="#C0C0C0" type="office" />
      <Building position={[0, 0, -30]} size={[12, 25, 10]} color="#808080" type="skyscraper" />
      <Building position={[0, 0, 30]} size={[10, 20, 10]} color="#A0A0A0" type="office" />
      
      {/* Residential Houses */}
      <Building position={[-40, 0, -20]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      <Building position={[-40, 0, -10]} size={[4, 6, 4]} color="#E0E0E0" type="residential" />
      <Building position={[-40, 0, 0]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      <Building position={[-40, 0, 10]} size={[4, 6, 4]} color="#E0E0E0" type="residential" />
      <Building position={[-40, 0, 20]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      
      <Building position={[40, 0, -20]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      <Building position={[40, 0, -10]} size={[4, 6, 4]} color="#E0E0E0" type="residential" />
      <Building position={[40, 0, 0]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      <Building position={[40, 0, 10]} size={[4, 6, 4]} color="#E0E0E0" type="residential" />
      <Building position={[40, 0, 20]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      
      <Building position={[-20, 0, -40]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      <Building position={[-10, 0, -40]} size={[4, 6, 4]} color="#E0E0E0" type="residential" />
      <Building position={[0, 0, -40]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      <Building position={[10, 0, -40]} size={[4, 6, 4]} color="#E0E0E0" type="residential" />
      <Building position={[20, 0, -40]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      
      <Building position={[-20, 0, 40]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      <Building position={[-10, 0, 40]} size={[4, 6, 4]} color="#E0E0E0" type="residential" />
      <Building position={[0, 0, 40]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      <Building position={[10, 0, 40]} size={[4, 6, 4]} color="#E0E0E0" type="residential" />
      <Building position={[20, 0, 40]} size={[4, 6, 4]} color="#D0D0D0" type="residential" />
      
      {/* Additional Commercial Buildings */}
      <Building position={[-15, 0, -25]} size={[6, 12, 6]} color="#B0B0B0" type="office" />
      <Building position={[15, 0, -25]} size={[6, 14, 6]} color="#A0A0A0" type="office" />
      <Building position={[-15, 0, 25]} size={[6, 10, 6]} color="#C0C0C0" type="office" />
      <Building position={[15, 0, 25]} size={[6, 16, 6]} color="#909090" type="office" />
      
      {/* Streetlights - Grid Pattern */}
      <Streetlight position={[-20, 0, 0]} />
      <Streetlight position={[-10, 0, 0]} />
      <Streetlight position={[0, 0, 0]} />
      <Streetlight position={[10, 0, 0]} />
      <Streetlight position={[20, 0, 0]} />
      <Streetlight position={[0, 0, -20]} />
      <Streetlight position={[0, 0, -10]} />
      <Streetlight position={[0, 0, 10]} />
      <Streetlight position={[0, 0, 20]} />
      <Streetlight position={[-20, 0, -20]} />
      <Streetlight position={[-20, 0, 20]} />
      <Streetlight position={[20, 0, -20]} />
      <Streetlight position={[20, 0, 20]} />
      
      {/* Cars - More realistic parking */}
      <Car position={[-18, 0, 0]} color="#FF0000" />
      <Car position={[-8, 0, 0]} color="#0000FF" />
      <Car position={[8, 0, 0]} color="#00FF00" />
      <Car position={[18, 0, 0]} color="#FFFF00" />
      <Car position={[0, 0, -18]} color="#FF00FF" />
      <Car position={[0, 0, -8]} color="#00FFFF" />
      <Car position={[0, 0, 8]} color="#FFA500" />
      <Car position={[0, 0, 18]} color="#800080" />
      <Car position={[-15, 0, -15]} color="#FF4500" />
      <Car position={[15, 0, -15]} color="#32CD32" />
      <Car position={[-15, 0, 15]} color="#FF1493" />
      <Car position={[15, 0, 15]} color="#1E90FF" />
      <Car position={[-25, 0, 0]} color="#FFD700" />
      <Car position={[25, 0, 0]} color="#DC143C" />
      <Car position={[0, 0, -25]} color="#00CED1" />
      <Car position={[0, 0, 25]} color="#9370DB" />
      
      {/* Trees - Scattered throughout the city with variety */}
      <CityTree position={[-10, 0, -5]} type="oak" />
      <CityTree position={[10, 0, -5]} type="pine" />
      <CityTree position={[-10, 0, 5]} type="oak" />
      <CityTree position={[10, 0, 5]} type="palm" />
      <CityTree position={[-30, 0, -10]} type="pine" />
      <CityTree position={[30, 0, -10]} type="oak" />
      <CityTree position={[-30, 0, 10]} type="palm" />
      <CityTree position={[30, 0, 10]} type="pine" />
      <CityTree position={[-5, 0, -35]} type="oak" />
      <CityTree position={[5, 0, -35]} type="pine" />
      <CityTree position={[-5, 0, 35]} type="palm" />
      <CityTree position={[5, 0, 35]} type="oak" />
      <CityTree position={[-35, 0, -5]} type="pine" />
      <CityTree position={[35, 0, -5]} type="oak" />
      <CityTree position={[-35, 0, 5]} type="palm" />
      <CityTree position={[35, 0, 5]} type="pine" />
      
      {/* Additional trees for more variety */}
      <CityTree position={[-20, 0, -20]} type="oak" />
      <CityTree position={[20, 0, -20]} type="pine" />
      <CityTree position={[-20, 0, 20]} type="palm" />
      <CityTree position={[20, 0, 20]} type="oak" />
      <CityTree position={[0, 0, -15]} type="pine" />
      <CityTree position={[0, 0, 15]} type="oak" />
      <CityTree position={[-15, 0, 0]} type="palm" />
      <CityTree position={[15, 0, 0]} type="pine" />
      
      {/* Rocks scattered around */}
      <Rock position={[-12, 0.3, 3]} type="boulder" scale={1.2} />
      <Rock position={[12, 0.3, -3]} type="small" scale={0.8} />
      <Rock position={[-3, 0.3, -12]} type="flat" scale={1.1} />
      <Rock position={[3, 0.3, 12]} type="boulder" scale={0.9} />
      <Rock position={[-25, 0.3, 5]} type="small" scale={1.0} />
      <Rock position={[25, 0.3, -5]} type="flat" scale={1.3} />
      <Rock position={[-5, 0.3, -25]} type="boulder" scale={0.7} />
      <Rock position={[5, 0.3, 25]} type="small" scale={1.1} />
      
      {/* Bushes for ground cover */}
      <Bush position={[-8, 0.2, 2]} scale={0.8} />
      <Bush position={[8, 0.2, -2]} scale={1.0} />
      <Bush position={[-2, 0.2, -8]} scale={0.9} />
      <Bush position={[2, 0.2, 8]} scale={1.1} />
      <Bush position={[-18, 0.2, 8]} scale={0.7} />
      <Bush position={[18, 0.2, -8]} scale={1.2} />
      <Bush position={[-8, 0.2, -18]} scale={0.8} />
      <Bush position={[8, 0.2, 18]} scale={1.0} />
      
      {/* Urban details - More scattered */}
      <TrashCan position={[-3, 0, 3]} />
      <TrashCan position={[3, 0, -3]} />
      <TrashCan position={[-15, 0, 5]} />
      <TrashCan position={[15, 0, -5]} />
      <TrashCan position={[-5, 0, -15]} />
      <TrashCan position={[5, 0, 15]} />
      <TrashCan position={[-25, 0, 0]} />
      <TrashCan position={[25, 0, 0]} />
      
      <Bench position={[-6, 0, 0]} />
      <Bench position={[6, 0, 0]} />
      <Bench position={[-20, 0, -10]} />
      <Bench position={[20, 0, 10]} />
      <Bench position={[-10, 0, -20]} />
      <Bench position={[10, 0, 20]} />
      <Bench position={[0, 0, -30]} />
      <Bench position={[0, 0, 30]} />
      
      {/* Pink Flowers scattered around the city */}
      <PinkFlower position={[2, 0.1, 2]} scale={0.8} color="#f06292" />
      <PinkFlower position={[-2, 0.1, -2]} scale={0.7} color="#e91e63" />
      <PinkFlower position={[7, 0.1, -5]} scale={0.9} color="#f8bbd0" />
      <PinkFlower position={[-7, 0.1, 5]} scale={0.6} color="#f48fb1" />
      <PinkFlower position={[4, 0.1, 3]} scale={0.8} color="#f06292" />
      <PinkFlower position={[-4, 0.1, -3]} scale={0.7} color="#e91e63" />
      <PinkFlower position={[9, 0.1, 2]} scale={0.9} color="#f8bbd0" />
      <PinkFlower position={[-9, 0.1, -2]} scale={0.6} color="#f48fb1" />
      <PinkFlower position={[1, 0.1, -7]} scale={0.8} color="#f06292" />
      <PinkFlower position={[-1, 0.1, 7]} scale={0.7} color="#e91e63" />
      <PinkFlower position={[5, 0.1, -8]} scale={0.9} color="#f8bbd0" />
      <PinkFlower position={[-5, 0.1, 8]} scale={0.6} color="#f48fb1" />
      <PinkFlower position={[8, 0.1, 6]} scale={0.8} color="#f06292" />
      <PinkFlower position={[-8, 0.1, -6]} scale={0.7} color="#e91e63" />
      <PinkFlower position={[3, 0.1, 9]} scale={0.9} color="#f8bbd0" />
      <PinkFlower position={[-3, 0.1, -9]} scale={0.6} color="#f48fb1" />
      
      {/* Pink Hearts scattered around the city */}
      <PinkHeart position={[6, 0.2, -4]} scale={1.1} color="#f06292" />
      <PinkHeart position={[-6, 0.2, 4]} scale={0.9} color="#e91e63" />
      <PinkHeart position={[3, 0.2, 1]} scale={1.0} color="#f8bbd0" />
      <PinkHeart position={[-3, 0.2, -1]} scale={0.8} color="#f48fb1" />
      <PinkHeart position={[9, 0.2, -3]} scale={1.2} color="#f06292" />
      <PinkHeart position={[-9, 0.2, 3]} scale={0.7} color="#e91e63" />
      <PinkHeart position={[1, 0.2, 8]} scale={1.1} color="#f8bbd0" />
      <PinkHeart position={[-1, 0.2, -8]} scale={0.9} color="#f48fb1" />
      <PinkHeart position={[7, 0.2, 1]} scale={1.0} color="#f06292" />
      <PinkHeart position={[-7, 0.2, -1]} scale={0.8} color="#e91e63" />
      <PinkHeart position={[4, 0.2, -6]} scale={1.2} color="#f8bbd0" />
      <PinkHeart position={[-4, 0.2, 6]} scale={0.7} color="#f48fb1" />
      <PinkHeart position={[8, 0.2, 4]} scale={1.1} color="#f06292" />
      <PinkHeart position={[-8, 0.2, -4]} scale={0.9} color="#e91e63" />
      <PinkHeart position={[2, 0.2, 7]} scale={1.0} color="#f8bbd0" />
      <PinkHeart position={[-2, 0.2, -7]} scale={0.8} color="#f48fb1" />
      
      {/* Platforms (now as city elements) */}
      {platforms.map((p, i) => (
        <mesh key={i} position={p.position} receiveShadow castShadow>
          <boxGeometry args={p.size} />
          <meshStandardMaterial color="#808080" roughness={0.8} />
        </mesh>
      ))}

      {/* Interactive objects */}
      <MovingPlatform position={[0, 2, -6]} platforms={platforms} platformIndex={4} />
      <Door position={[16, 1, 0]} open={doorOpen} />
      <Button position={[14, 0.5, 0]} onPress={() => setDoorOpen(true)} />
      {/* Player and game objects */}
      {hasModel ? (
        <PlayerModel ref={playerRef} platforms={platforms} obstacles={obstacles} position={[0, 1, 0]} />
      ) : (
        <Player ref={playerRef} platforms={platforms} obstacles={obstacles} position={[0, 1, 0]} />
      )}
      {/* coins and a simple enemy */}
  <Coins playerRef={playerRef} positions={[[2, 1.5, 0], [8, 1.2, 0], [-4, 3.3, 0]]} />
      <CameraController targetRef={playerRef} />
      {/* simple HUD using Html for instructions and Parkour action */}
      <Html fullscreen>
        <div className="hud">
          <div className="hud-left">Use ZQSD/WASD or arrows to move, Space to jump</div>
          <div className="hud-right">
            <h5>Keybindings</h5>
          </div>
        </div>
        {/* Level complete overlay when enough coins collected (example threshold 3) */}
        {coins >= 3 && (
          <div className="game-overlay">
            <div className="overlay-panel">
              <h2>Level {level} Complete!</h2>
              <p>You collected {coins} coins.</p>
              <button onClick={() => nextLevel()}>Next Level</button>
            </div>
          </div>
        )}
        {/* Game over overlay */}
        {lives <= 0 && (
          <div className="game-overlay">
            <div className="overlay-panel">
              <h2>Game Over</h2>
              <p>Restart and try again.</p>
              <button onClick={() => resetGame()}>Restart</button>
            </div>
          </div>
        )}
      </Html>
    </Canvas>
  )
}


// Note: we check for model availability inside the Scene component on mount.

function Coins({ playerRef, positions = [] }) {
  const collectCoin = useStore((s) => s.collectCoin)
  const coinsRef = useRef([])
  const [collected, setCollected] = useState(Array(positions.length).fill(false))
  const [showSparkles, setShowSparkles] = useState(Array(positions.length).fill(false))

  useFrame(() => {
    stepWorld()
    const playerPos = playerRef.current ? playerRef.current.position : null
    if (!playerPos) return
    positions.forEach((pos, i) => {
      const cr = coinsRef.current[i]
      if (!cr) return
      cr.rotation.y += 0.1
      if (!collected[i] && playerPos.distanceTo(cr.position) < 1) {
        collectCoin()
        setCollected((prev) => {
          const arr = [...prev]; arr[i] = true; return arr;
        })
        setShowSparkles((prev) => {
          const arr = [...prev]; arr[i] = true; return arr;
        })
        setTimeout(() => {
          setShowSparkles((prev) => {
            const arr = [...prev]; arr[i] = false; return arr;
          })
        }, 1000)
      }
    })
  })

  return (
    <group>
      {positions.map((p, i) => {
        const { scale, rotation } = useSpring({
          scale: collected[i] ? 0 : 1,
          rotation: [0, 0, 0],
          config: { tension: 300, friction: 20 },
        })
        return (
          <group key={i} position={p}>
            <a.mesh
          ref={(el) => (coinsRef.current[i] = el)}
          rotation={[0, 0, 0]}
          castShadow
              scale-x={scale}
              scale-y={scale}
              scale-z={scale}
            >
              <torusGeometry args={[0.25, 0.08, 18, 32]} />
              <meshPhysicalMaterial 
                color="#ffd7fa" 
                metalness={0.8} 
                roughness={0.2} 
                clearcoat={0.6} 
                iridescence={0.4}
                emissive="#ffa"
                emissiveIntensity={0.3}
              />
              {/* Heart pattern */}
              <mesh position={[0, 0, 0.13]} scale={[0.18, 0.18, 0.01]}>
                <sphereGeometry args={[1, 8, 8]} />
                <meshStandardMaterial color="#f06292" />
        </mesh>
            </a.mesh>
            {showSparkles[i] && (
              <Sparkles count={15} scale={1.5} size={1.5} speed={0.6} color="#ffd700" />
            )}
          </group>
        )
      })}
    </group>
  )
}
