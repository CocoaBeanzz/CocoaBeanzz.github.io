---
math: true
title: "Reimagining iTunes Magnetosphere with Blender Geometry Nodes"
date: 2026-12-12
image: /docs/assets/images/projects/magnetosphere/final-frame.jpg
tags: [Blender, Geometry Nodes, Audio Programming, Tech, Tech Overview]
description: "A 3D take on the iconic iTunes visualizer in Blender 5.3 with Geometry Nodes."
seo_title: "iTunes Magnetosphere Visualizer in Blender Geometry Nodes"
seo_description: "A breakdown of a 3D recreation of the iTunes Magnetosphere visualizer in Blender 5.3 Geometry Nodes: audio analysis, particle simulation, trails and materials."
---

## Overview
![Large ribbons sweeping over three pulsing cores while particles burst outward, the colors shifting from blue through violet to red and gold](/docs/assets/images/projects/magnetosphere/full-open.mp4 "My version in motion, with the background hidden.")

A client wanted a music video scene based on the original iTunes Magnetosphere visualizer from 2008. With Blender 5.3 freshly released with its new Sample Sound Frequencies geometry node, I saw this as a great opportunity to build the project as a procedural 3D scene, with the music pushing the particles around directly instead of playing back a set of baked animation curves, which is how I used to approach these projects.

The Sample Sound Frequencies node measures the music magnitude per frequency range with Fourier Transforms, Simulation Zones manage physics, and named attributes pass the results into the geometry and materials.

The scene consists of three charged core spheres, 1,500 charged particles, a short position history rendered as a trail for every particle, and a second, sparser history that generates longer curved filaments.
All of it is emissive geometry, finished in the compositor.

The signal path is:

`Audio → Band Magnitudes → Forces → Simulation State → Geometry → Attributes → Shaders`

This article first walks through recreating the original visualizer, then covers the changes I made for the music video under [Artistic Direction](#artistic-direction). The node graphs are screenshots of the music video version, so some of their values will differ from the text.

![The top-level Geometry Nodes tree, from the band magnitudes on the left to the joined geometry on the right](/docs/assets/images/projects/magnetosphere/graph-overview.png "The top-level graph. The six bands enter at the left, and the cores, particles, trails and filaments are joined at the right.")

## Reference
[Magnetosphere by Robert Hodgin](https://roberthodgin.com/project/magnetosphere) began as a series of studies in attractive and repulsive forces.
It was released as an iTunes plug-in in 2007 and became the default visualizer in iTunes 8 the following year.

The original is a charged particle system. Each particle carries a signed charge and is assigned a frequency from an FFT, and the magnitude at that frequency modulates both the particle's charge and the strength of the forces acting on it. None of the motion is choreographed.

I used this model as a starting point rather than trying to match the original renderer or its presets, which are not documented. The main differences in the 3D version are:

- The charges come from three visible cores, which are also simulated.
- Position and velocity both persist between frames, so the particles have momentum.
- Motion trails are curve geometry generated from recorded particle positions.
- The original composited flat shapes additively, while this is a 3D scene with perspective and occlusion.

![Three black spheres with glowing particles and bright streaks bursting out between them](/docs/assets/images/projects/magnetosphere/hodgin-itunes-visualizer.jpg "The original in iTunes. Image by Robert Hodgin, cropped from his project page.")
![Three violet spheres on black, with bright trails and particles streaming outward around them](/docs/assets/images/projects/magnetosphere/recreation-frame.jpg "The recreation, rendered with the settings in this walkthrough.")

## Audio Analysis
Sample Sound Frequencies runs a windowed FFT on a Sound datablock at a given time and returns the magnitude within a frequency range. Previously, this kind of project required either an external analyzer or an F-curve baked for every band. With the analysis inside the node tree, changing the song only requires swapping the datablock.

I used six of these nodes, all sharing the same Sound and Scene Time inputs:

| Band | Range |
|---|---|
| Sub-bass | 30 to 80 Hz |
| Bass | 80 to 250 Hz |
| Low-mid | 250 to 600 Hz |
| Mid | 600 to 2,000 Hz |
| High-mid | 2,000 to 6,000 Hz |
| Treble | 6,000 to 14,000 Hz |

All six use a 2048-point FFT with a Hann window, across all channels.

### FFT Size
At 48 kHz, a 2048-sample window spans 42.7 ms, just over one frame at 24 FPS. This keeps transients on the frames where they occur, but low-frequency resolution suffers for it. Bins are 23.4 Hz apart and the main lobe of a Hann window is four bins wide, or about 94 Hz, which is wider than the entire sub-bass band. Sub-bass and bass can't be fully separated at this size. With a full-scale 55 Hz sine, the sub-bass band reads 0.70, but the bass band also reads 0.29.

An 8192-point FFT would narrow the main lobe to about 23 Hz, but its window spans 171 ms, or roughly four frames. I prioritized timing, since a late transient is far more noticeable than some crosstalk between two bands that drive similar forces. I ran into the same tradeoff in Kouncil and ended up [using two FFT sizes](/tools/blog/Kouncil-Two-FFT-Sizes).

### Band Routing
Each band modulates its own set of parameters, rather than being mapped to a single global intensity value:

- Sub-bass and bass: core scale and radial repulsion
- Mids: orbital force on the cores and particles
- High-mid and treble: noise force amplitude and particle emission

With a single intensity value, a sub drop and a hi-hat pattern of equal level would produce the same motion.

Note that Sample Sound Frequencies only analyzes the audio and does not play it. The same file also needs to be added to the Video Sequencer, with playback set to Sync to Audio. Both must start on the same frame, or the motion will be offset from the music by that amount.

![Six Sample Sound Frequencies nodes, each with its own frequency range, fed by one Sound input and one Scene Time node](/docs/assets/images/projects/magnetosphere/band-magnitudes.png "The six analysis bands, sharing one Sound datablock, time input and FFT size.")

## Core Simulation
The cores are three Icospheres instanced on points. They start in a loose triangle with alternating charges:

$$q_{core} = \{+1, -1, +1\}$$

Each core stores its own velocity and is updated inside a Simulation Zone. Rather than rotating the three points as a rigid object, I wanted them to move as a coupled system. The force on each core is the sum of:

- A spring force pulling it toward the origin
- Radial repulsion pushing it away from the origin, softened near the center
- A separation force between each pair of cores
- An orbital force along the cross product of the radial direction and the vertical axis
- Noise from a 4D Noise Texture, with Scene Time as the fourth coordinate and its amplitude scaled by the high-mid and treble bands

The spring and repulsion terms are:

$$\mathbf{F}_{spring} = -1.4\,\mathbf{P}$$

$$\mathbf{F}_{repulsion} = \frac{8 + 2A_{sub} + A_{bass}}{r^2 + 0.35}\,\hat{\mathbf{r}}$$

Here, $$r$$ is the distance from the origin, and the added 0.35 keeps the repulsion from blowing up as $$r$$ approaches zero.

### Radial Response
The cores settle where the spring and repulsion balance. Ignoring the other three forces, this happens at $$r \approx 1.72$$ with no input and at $$r \approx 1.93$$ with both low bands at 1. A 37.5% increase in repulsion only moves the cores out by 12%, so the size of the cluster changes much less than the bass does.

Around that resting radius, each core behaves as a damped harmonic oscillator with a natural frequency of about 0.31 Hz and a damping ratio of about 0.5. In audio terms, this is a second-order lowpass filter with a Q of about 1, applied to the low-frequency envelope. A sustained bass note moves the cores to their new radius with about 15% overshoot, while a 100 ms kick only moves them about 14% of the way there.

In practice, this means the core positions follow the phrasing of the music, but mostly miss individual kicks. Bass magnitude is also mapped directly to the scale of the spheres, which bypasses the simulation and makes the kicks visible again.

### Integration
Velocity is integrated from the summed force and a damping term:

$$\mathbf{v}_{new} = (\mathbf{v}_{old} + \mathbf{F}\,\Delta t)\,\max(0,\ 1 - 2\Delta t)$$

The position is then updated using the new velocity, which makes this a semi-implicit Euler step.

The damping factor is a first-order approximation of $$e^{-2\Delta t}$$. At 24 FPS it comes out to 0.917, where the exact value is 0.920. Taking $$\Delta t$$ from the Simulation Zone keeps the damping consistent if the frame rate changes. The clamp to zero is there because a $$\Delta t$$ over half a second would otherwise reverse the velocity.

![Nodes for the spring, repulsion, orbital and noise forces, summed from left to right](/docs/assets/images/projects/magnetosphere/core-forces.png "The force terms for each core. Spring and radial repulsion at the top, then orbital force and noise.")

![The complete core Simulation Zone](/docs/assets/images/projects/magnetosphere/core-simulation.png "The complete core Simulation Zone. Pairwise separation is at the top, and velocity integration at the lower right.")

## Particle Simulation
The particle system begins with a Mesh Line of 1,500 points, close to the count Hodgin mentions for the original at interactive frame rates. Random vectors are normalized and scaled to distribute the particles in a shell between radii 3.2 and 7.2. Each particle receives a stable ID, a tangential initial velocity, and a random charge:

$$q_p \in \{-1, +1\}$$

Velocity is stored in a named vector attribute and updated inside a second Simulation Zone.

### Electric Force
I built the influence of a single core as a reusable node group that takes the core's position and charge. It is evaluated once for each core, and the three resulting forces are summed:

$$\mathbf{F}_{electric} = \sum_{i=1}^{3} 18\,\frac{q_p\,q_i}{d_i^2 + 0.75}\,\frac{\mathbf{P} - \mathbf{C}_i}{d_i}$$

$$\mathbf{P}$$ is the particle position, $$\mathbf{C}_i$$ is the position of core $$i$$, and $$d_i$$ is the distance between them. The sign of the charge product determines whether the particle is attracted or repelled.

The 0.75 in the denominator limits the force from each core to $$18 / 0.75 = 24$$. Without it, the force would reach 1,800 at a distance of 0.1, which is far too large to integrate with a timestep of 1/24 s.

Since the charges of the cores add up to +1, particles far from the cluster see something close to a single positive charge, which pulls in the negative particles and pushes out the positive ones. Closer in, the individual cores take over and the field changes sign from one core to the next. The cores are also moving the whole time, so a particle never settles into a closed orbit.

### Collision Handling
Electric force alone would let the attracted particles fly straight through the cores, so I handle collisions in two steps.

First, a separate collision force activates within a minimum distance of each core. It points away from the core, and its magnitude increases with penetration depth. This makes for a soft contact, but it only affects particles that are already inside the boundary. A fast particle can still end up deep inside a core after a single timestep.

To catch those, a position correction runs after velocity integration and moves any particle inside the boundary back to its surface, so particles never render inside a core. It only checks where a particle ends up, so one fast enough to cross the whole boundary in a single step would still get through. With the softened force and damping, this is unlikely at these speeds.

### Orbital and Boundary Forces
The mids drive an orbital force on the particles as well, and particles beyond the outer radius receive an inward force. The velocity update has the same structure as the cores, with the damping amount exposed as a parameter:

$$\mathbf{v}_{new} = (\mathbf{v}_{old} + \mathbf{F}_{total}\,\Delta t)\,\max(0,\ 1 - \lambda\Delta t)$$

The damping $$\lambda$$ also affects the trails. Each trail covers the distance its particle traveled over a fixed lifetime, so too much damping leaves the trails too short to see.

![The particle Simulation Zone, with core, orbital and boundary forces summed and integrated](/docs/assets/images/projects/magnetosphere/particle-simulation.png "The particle Simulation Zone. Core, orbital and boundary forces are summed, damped and integrated.")

![The Core Force group, with an electrostatic and a repulsion node group for each of the three cores](/docs/assets/images/projects/magnetosphere/core-force.png "Inside the Core Force group, with one electric and one repulsion evaluation per core.")

![Particles orbiting three moving cores and streaming between them](/docs/assets/images/projects/magnetosphere/recreation.mp4 "The recreation in motion, with a damping coefficient of 2, a collision boundary of 0.45 and a penalty stiffness of 60.")

## Trails and Filaments
The trails are generated from simulation history rather than motion blur, which only covers the shutter interval of a single frame. These trails need to span several seconds.

### Position History
Each particle sample stores two named attributes:

- `trail_id`: the ID of the particle that produced the sample
- `trail_time`: the scene time when the sample was recorded

At each simulation step, the current particle positions are joined with the previous history, and samples older than the configured lifetime are deleted. This creates a rolling history of positions, stored as loose vertices.

The trails and filaments each have their own history, with lifetimes of 1.5 and 4 seconds.

### Decimating Before Accumulation
My first implementation of the filaments accumulated all 1,500 particle trajectories and selected a subset only when generating the curves. This reduced the number of visible filaments, but did nothing to reduce the stored history. 97% of it was never rendered.

I moved the selection before the accumulation instead, keeping every thirtieth particle for a total of 50 trajectories. At 24 FPS, the resulting history sizes are:

| Buffer | Particles | Lifetime | Samples |
|---|---|---|---|
| Trails | 1,500 | 1.5 s | 54,000 |
| Filaments, decimated at render | 1,500 | 4 s | 144,000 |
| Filaments, decimated at input | 50 | 4 s | 4,800 |

These also scale with frame rate, so the same settings at 60 FPS would store 2.5 times as many samples.

### Curve Generation
The history is stored as mesh geometry, so Mesh to Points converts its vertices to a point cloud first. Points to Curves then groups the samples using `trail_id` as the Curve Group ID, and sorts them using `trail_time` as the Weight.

The resulting splines are set to Catmull-Rom, which passes smoothly through every recorded position, and evaluated at a reduced resolution. A sine-shaped radius profile tapers each one toward both ends, and Curve to Mesh sweeps a low-resolution Curve Circle along it.

![A Simulation Zone holding two geometry states, each with its own selection and age filter](/docs/assets/images/projects/magnetosphere/trail-histories.png "The two history buffers. Each is decimated before accumulation, then filtered by age.")

![Points to Curves, Set Spline Type, Set Spline Resolution, Set Curve Radius and Curve to Mesh in sequence](/docs/assets/images/projects/magnetosphere/filament-mesh.png "Filament generation, from stored points to swept mesh.")

## Materials and Shaders
The audio reaches the materials through named attributes. Store Named Attribute writes the band magnitudes to the geometry, and an Attribute node in each material reads them back to modulate emission strength or color. This way, none of the materials need to be wired to the audio directly.

Core emission follows the low bands and particle emission follows the high bands, while the filaments have their own audio-driven intensity control.

The Attribute node has to match how the geometry was made. The cores and particles are instances, with their attributes stored on the instancing points, so their Attribute nodes are set to Instancer. The filaments are actual mesh generated by Curve to Mesh, so theirs are set to Geometry.

The materials are emission shaders with separate base colors and intensity ranges. The compositor adds Fog Glow, film grain, chromatic aberration, and sensor noise.

I kept the brightness of the surface separate from the size of the halo around it, with emission strength controlling the former and Fog Glow the latter. Raising emission strength to get a bigger halo pushes the surface past the display range, where it clips to white and loses its color.

![Core material nodes, with an Instancer attribute named Sub scaling a Voronoi pattern](/docs/assets/images/projects/magnetosphere/core-material.png "The core material, reading the sub-bass magnitude from the instancing points.")

![Particle material nodes, with an Instancer attribute named High Mid driving emission strength](/docs/assets/images/projects/magnetosphere/particle-material.png "The particle material, reading the high-mid magnitude the same way.")

![The scene without compositing, with crisp thin lines](/docs/assets/images/projects/magnetosphere/compositor-off.jpg "Emission only.")
![The same frame with glowing particles and brighter ribbons](/docs/assets/images/projects/magnetosphere/compositor-on.jpg "With bloom and image effects. The background is hidden in both.")

## Artistic Direction
![Blue ribbons arching over three glowing pink cores, with pink particles scattered across black](/docs/assets/images/projects/magnetosphere/final-frame.jpg "A frame from my version, with the background hidden.")

Everything up to this point recreates Magnetosphere. For the music video, I took it in my own direction, with particles streaking out of the cores and woven ribbons sweeping between them. The overall structure is the same, with these settings changed:

| Setting | Magnetosphere | My version |
|---|---|---|
| Frame rate | 24 FPS | 60 FPS |
| FFT size | 2048 | 4096 |
| Core spring | 1.4 | 4 |
| Core repulsion | $$8 + 2A_{sub} + A_{bass}$$ | $$5 + 4A_{sub} + 2A_{bass}$$ |
| Particle start radius | 3.2 to 7.2 | 3.2 to 4 |
| Particle damping | 2 | 20 |
| Trail lifetime | 1.5 s | 0.5 s |
| Filament lifetime | 4 s | 1 s |
| Filament particles | Every 30th | Every 100th |

### Harder Core Response
I made the spring stiffer and doubled the influence of the bass. The cores now rest at $$r \approx 0.97$$ and expand to $$r \approx 1.32$$, an increase of 36% rather than 12%. They also react faster, with a natural frequency of about 0.5 Hz and a damping ratio of about 0.32. A sustained note overshoots by about 40%, and a 100 ms kick moves the cores about 27% of the way.

One of the two separation terms is also measured from the fixed point $$(1, 1, 1)$$ rather than the core's own position, which pulls the cluster off center.

![Three glowing spheres circling each other, swelling and brightening with the music](/docs/assets/images/projects/magnetosphere/cores.mp4 "The cores alone. Bass sets their scale, and sub-bass sets their brightness.")

### Streaking Particles
The biggest change is in the electric force. Rather than the squared distance, the denominator uses the average of the three components of the offset:

$$\mathbf{F}_{electric} = \sum_{i=1}^{3} 18\,\frac{q_p\,q_i}{\frac{1}{3}(\delta_x + \delta_y + \delta_z) + 0.75}\,\hat{\boldsymbol{\delta}}, \qquad \boldsymbol{\delta} = \mathbf{P} - \mathbf{C}_i$$

This is not physically accurate at all. The average can be negative, so there is a plane beside each core where the denominator crosses zero. The force spikes near that plane and flips sign on the other side, and any particle that lands there gets thrown. Over the first seven seconds, some particles travel more than 1,200 units from the origin. With the squared distance and all other settings the same, none of them get past 4.2.

The higher damping keeps this under control. At 20, velocity decays with a time constant of about 50 ms, or three frames, so a thrown particle stops almost immediately and the boundary force brings it back.

I also replaced the collision boundary with a short-range repulsion that ignores charge:

$$\mathbf{F}_{repulsion} = \sum_{i=1}^{3} \frac{k_i}{d_i^2 + 0.01}\,\frac{\mathbf{P} - \mathbf{C}_i}{d_i}$$

For the second and third cores, $$k = 1$$. For the first, $$k = -50A_{bass}$$, which turns it into an attractor. Each bass note pulls the entire swarm toward that core, then lets go as the note decays. Without the collision boundary, particles can pass through the cores in this version.

![Particles streaming between and away from the three cores, leaving short dotted trails](/docs/assets/images/projects/magnetosphere/swarm.mp4 "The swarm around the cores, with the filaments and background hidden.")

### Woven Filaments
The filaments use the particle ID modulo 100 as their Curve Group ID, which is zero for every particle that passes the selection. All 15 trajectories end up in the same group and become one long spline. Since the samples are sorted by time, the spline visits all 15 particles at each recorded step before moving on to the next. Each pass lands close to the previous one, and together they look like woven ribbons.

I left the selected particles out of the ordinary trails, and the filaments taper to a tenth of their radius rather than to zero.

![Long woven ribbons sweeping across a black background](/docs/assets/images/projects/magnetosphere/filaments.mp4 "The filaments alone. Each ribbon is made of consecutive passes of the same spline.")

The shorter lifetimes make up for the higher frame rate. The trail history holds 46,035 samples and the filament history holds 915, where decimating at render would have stored 91,500. With so few samples, I could raise the spline resolution to 32 for smoother ribbons. This does make the filaments heavier to render, at 175,494 vertices compared to 138,105 for all of the trails.

![A dense burst of recorded positions from every particle](/docs/assets/images/projects/magnetosphere/history-full.jpg "Decimated at render, with 91,500 samples in the buffer.")
![A handful of recorded paths on black](/docs/assets/images/projects/magnetosphere/history-decimated.jpg "Decimated at input, with 915.")

### Color and Light
Sub-bass drives the emission of the cores, and high-mids drive the particles. The trails and filaments glow at a constant strength, so the audio only affects their motion. The flicker on the surface of the cores is an animated Voronoi pattern.

All of the materials share one color group, which outputs a base hue along with the hues 30 degrees to either side of it. This allows the whole palette to shift over time while the colors stay related. The large shapes in the background are a 4D noise texture in the World shader. The compositor uses Bloom rather than Fog Glow, with a clarity adjustment at the end.

## Rendering and Performance
Each frame of a Simulation Zone depends on the one before it, so a render that starts at an arbitrary frame needs access to the full simulation history. I first noticed this in command-line renders, where the particles did not update. After baking the simulations to disk, individual frames rendered correctly from a fresh background process.

Long renders are less reliable. Both the GUI and the command-line renderer crash intermittently after anywhere from a few hundred to a couple thousand frames, sometimes with memory usage climbing beforehand. I initially suspected the compositor because disabling it improved one test, but later crashes without it showed that it was not the only cause.

The remaining candidates are simulation cache retention and accumulated evaluated geometry. I haven't isolated which, but both are known issues in Blender 5.3 with pending pull requests at the time of this writing.

As a workaround, I used a Python script to split the frame range across several Blender processes, each of which releases its memory on exit. If any process failed to produce any frame within 2 minutes, it was terminated and a new process began where it left off, re-rendering the last frame to account for any incomplete render.
This relies on the baked simulations, since each process has to be able to start at any frame.

The most useful optimization so far was decimating the filament history before accumulation. Reducing the resolution of both the splines and the Curve Circle also helps, since the vertex count of the filament mesh is the product of the two.

## Next Steps
- Audio-driven bursts: The current mappings all follow band magnitude, which can't tell an onset from a sustained level. Detecting positive spectral flux per band would allow for radial impulses, particle releases, and filament flares on transients.
- Visual modes: Presets for particle density, core behavior, force balance, and color. The original's modes are not documented, so these will be approximations.
- Camera: Movement, lock, freeze, and reset controls.
- Palettes: Color selection and cycling, independent of the simulation.
- Render stability: Isolate the memory growth and find a reliable way to render full-length animations.

![The whole simulation in front of large glowing background shapes, changing color with the music](/docs/assets/images/projects/magnetosphere/full-close.mp4 "The full scene with its background, from the music video's camera.")

## References
- [Robert Hodgin - Magnetosphere](https://roberthodgin.com/project/magnetosphere)
- [Robert Hodgin - Magnetosphere 2.0](https://roberthodgin.com/project/magnetosphere-2-0)
- [Blender 5.3 Manual - Sample Sound Frequencies](https://docs.blender.org/manual/en/5.3/modeling/geometry_nodes/utilities/sound/sample_sound_frequencies.html)
- [Blender 5.3 Manual - Simulation Zone](https://docs.blender.org/manual/en/5.3/modeling/geometry_nodes/simulation/simulation_zone.html)
- [Blender 5.3 Manual - Store Named Attribute](https://docs.blender.org/manual/en/5.3/modeling/geometry_nodes/attribute/store_named_attribute.html)
- [Blender 5.3 Manual - Attribute Node](https://docs.blender.org/manual/en/5.3/render/shader_nodes/input/attribute.html)
