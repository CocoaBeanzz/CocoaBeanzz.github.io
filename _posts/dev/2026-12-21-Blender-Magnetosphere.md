---
math: true
title: "Recreating iTunes Magnetosphere with Blender Geometry Nodes"
date: 2026-12-21
tags: [Blender, Geometry Nodes, Audio Programming, Tech, Tech Overview]
description: "A 3D take on the old iTunes visualizer in Blender 5.3: 1,500 charged particles around three moving cores, with forces modulated by per-band FFT magnitudes inside Geometry Nodes."
published: false   # a draft. Delete this line to let it go live.
---

## Overview
A client wanted a music video scene based on the original iTunes Magnetosphere visualizer from 2008. With Blender 5.3 freshly released with its new Sample Sound Frequencies geometry node, I saw this as a great opportunity to build the project as a procedural 3D scene, with the music pushing the particles around directly instead of playing back a set of baked animation curves, which is how I used to approach these projects.

The Sample Sound Frequencies node measures the music magnitude per frequency range with Fourier Transforms, Simulation Zones manage physics, and named attributes pass the results into the geometry and materials.

The scene consists of three charged core spheres, 1,500 charged particles, a short position history rendered as a trail for every particle, and a second, sparser history that generates longer curved filaments.
All of it is emissive geometry, finished in the compositor.

The signal path is:

`Audio → Band Magnitudes → Forces → Simulation State → Geometry → Attributes → Shaders`

**FIGURE 1:** Final render at full resolution. Three cores, the swarm, short trails and long filaments, with enough empty space to tell them apart.
A finished frame, with 1.5-second particle trails and 4-second filaments.
{: .figure-caption}

## Reference
[Magnetosphere by Robert Hodgin](https://roberthodgin.com/project/magnetosphere) began as a series of studies in attractive and repulsive forces.
It was released as an iTunes plug-in in 2007 and became the default visualizer in iTunes 8 the following year.

The original is a charged particle system.
Each particle carries a signed charge and is assigned a frequency from an FFT, whose magnitude modulates both its charge and the strength of the forces acting on it.
The audio is therefore an input to the dynamics, and the choreography is emergent.

I used that model as the starting point, without attempting to match the original renderer or its undocumented presets.
The 3D version departs from it in four ways:

- **Charge sources** - Three explicit cores act as the field sources, and are simulated themselves.
- **State** - Position and velocity both persist between frames, so the particles are integrated as second-order dynamics.
- **Trails** - Motion trails are swept curve geometry generated from recorded positions.
- **Depth** - The original composited flat shapes additively. This is a 3D scene with perspective and occlusion.

**FIGURE 2:** The original Magnetosphere beside the Blender version, in a similar composition or palette.
The original visualizer (left) and the Geometry Nodes version (right).
{: .figure-caption}

## Audio Analysis
Sample Sound Frequencies evaluates a windowed FFT of a Sound datablock at a given time and returns the magnitude within a frequency range.
Because the analysis is evaluated inside the node tree, it replaces both the external analyzer and the per-band baked F-curves this kind of project used to require, and a new track only requires swapping the datablock.

Six instances share the same Sound and Scene Time inputs:

| Band | Range |
|---|---|
| Sub-bass | 30 to 80 Hz |
| Bass | 80 to 250 Hz |
| Low-mid | 250 to 600 Hz |
| Mid | 600 to 2,000 Hz |
| High-mid | 2,000 to 6,000 Hz |
| Treble | 6,000 to 14,000 Hz |

All six use a 2048-point FFT with a Hann window, across all channels.

### Time-Frequency Resolution
At 48 kHz, a 2048-sample window spans 42.7 ms, just over one frame at 24 FPS.
That confines a transient to the frames around its onset, at the expense of low-frequency resolution.
Bins are 23.4 Hz apart, and the main lobe of a Hann window is four bins wide, or about 94 Hz.
That's wider than the entire sub-bass band, so sub-bass and bass can't be fully separated at this size.
With a steady 55 Hz sine, the sub-bass band reads 0.34, and 0.14 leaks into the bass band.

An 8192-point FFT narrows the main lobe to about 23 Hz, but its window spans 171 ms, or roughly four frames.
I prioritized temporal precision, since a late transient is far more visible than crosstalk between two bands that drive related forces.
This is the same tradeoff that led me to [split the FFTs in Kouncil](/tools/blog/Kouncil-Two-FFT-Sizes), where a long-term average made temporal resolution irrelevant.

### Band Routing
The bands modulate separate parameters, with no global intensity value:

- **Sub-bass and bass** - Core scale and radial repulsion.
- **Mids** - Orbital force on the cores and particles.
- **High-mid and treble** - Noise force amplitude and particle emission.

This preserves the spectral balance of the music in the motion.
Under a broadband envelope, a sub drop and a hi-hat pattern of equal level would produce the same response.

Sample Sound Frequencies only analyzes the datablock and has no part in playback.
The same file is placed in the Video Sequencer with playback set to Sync to Audio, and both have to share a start frame, since any offset between them becomes a constant latency between sound and motion.

**FIGURE 3:** Audio analysis node group. The six ranges, the shared Sound and Time inputs, and the FFT settings.
The six analysis bands, sharing one Sound datablock and time input.
{: .figure-caption}

## Core Simulation
The cores are three Icospheres instanced on points, initialized as a loose triangle with alternating charges:

$$q_{core} = \{+1, -1, +1\}$$

Each core stores its own velocity and is integrated inside a Simulation Zone, as a coupled three-body system instead of a rigid rotating formation.
The net force on each core is the sum of five terms:

- **Spring** - A linear restoring force toward the origin.
- **Radial repulsion** - A softened inverse-square force away from the origin.
- **Pairwise separation** - Repulsion between each pair of cores.
- **Orbital** - A tangential force along the cross product of the radial direction and the vertical axis.
- **Noise** - A 4D Noise Texture evaluated with Scene Time as the fourth coordinate, scaled by the high-mid and treble magnitudes.

The spring and repulsion terms are:

$$\mathbf{F}_{spring} = -1.4\,\mathbf{P}$$

$$\mathbf{F}_{repulsion} = \frac{8 + 2A_{sub} + A_{bass}}{r^2 + 0.35}\,\hat{\mathbf{r}}$$

$$r$$ is the distance from the origin, and the 0.35 softening term keeps the repulsion bounded as $$r$$ approaches zero.

### Radial Response
These two terms define an equilibrium radius.
In isolation from the other three, they balance at $$r \approx 1.72$$ with no input, and at $$r \approx 1.93$$ with both low bands at 1.
A 37.5% increase in repulsion therefore yields a 12% increase in radius, so the cluster's extent grows far more slowly than the input.

Linearized around the resting radius, each core is a damped harmonic oscillator with a natural frequency of about 0.31 Hz and a damping ratio of about 0.5.
In audio terms, that's a second-order lowpass filter with a Q of about 1, applied to the low-frequency envelope.
A sustained bass note moves the cores to the new equilibrium with about 15% overshoot, while a 100 ms kick displaces them by only about 14% of that distance.

The radial motion therefore follows phrasing more than individual hits.
Bass magnitude also drives the scale of the spheres directly, bypassing the integrator, which restores the transient response that the simulation filters out.

### Integration
Velocity accumulates the net force and is then damped:

$$\mathbf{v}_{new} = (\mathbf{v}_{old} + \mathbf{F}\,\Delta t)\,\max(0,\ 1 - 2\Delta t)$$

The position then advances by the updated velocity, making this a semi-implicit Euler step.
The damping factor is the first-order approximation of $$e^{-2\Delta t}$$.
At 24 FPS it evaluates to 0.917 against an exact 0.920, so taking $$\Delta t$$ from the Simulation Zone keeps the decay close to frame rate independent.
The clamp prevents the factor from going negative and inverting the velocity when $$\Delta t$$ exceeds half a second.

**FIGURE 4:** Core Simulation Zone. Spring, repulsion, pairwise separation, orbital force, noise and velocity integration.
The core Simulation Zone, from force accumulation to velocity integration.
{: .figure-caption}

## Particle Simulation
The particles originate from a 1,500-point Mesh Line, close to the count Hodgin cites for the original at interactive frame rates.
Normalized random vectors, scaled to radii between 3.2 and 7.2, distribute them in a spherical shell around the cores.
Each particle is assigned a stable ID, a tangential initial velocity and a random charge:

$$q_p \in \{-1, +1\}$$

Velocity is stored as a named vector attribute and updated in a second Simulation Zone.

### Electric Force
The influence of a single core is encapsulated in a node group that takes its position and charge.
The group is evaluated once per core, and the results are summed:

$$\mathbf{F}_{electric} = \sum_{i=1}^{3} 18\,\frac{q_p\,q_i}{d_i^2 + 0.75}\,\frac{\mathbf{P} - \mathbf{C}_i}{d_i}$$

$$\mathbf{P}$$ is the particle position, $$\mathbf{C}_i$$ is the position of core $$i$$, and $$d_i$$ is the distance between them.
Like charges yield a positive product and repel along $$\mathbf{P} - \mathbf{C}_i$$, and opposite charges attract.

The softening term bounds the force from each core at $$18 / 0.75 = 24$$.
An unsoftened inverse-square force reaches 1,800 at a distance of 0.1, which a fixed timestep of 1/24 s can't integrate stably.

The cores carry a net charge of +1, so the far field approximates a single positive monopole that attracts negative particles and repels positive ones.
Within the cluster, the individual contributions dominate and the field changes sign between neighboring cores.
Since the cores are in motion, the potential is time-varying, a particle's energy isn't conserved, and its orbit never closes.

### Collision Handling
Attraction alone would leave particles oscillating through the cores, so collisions are resolved in two stages.

The first is a penalty force.
Inside a minimum distance from each core, particles are accelerated along the outward normal in proportion to penetration depth.
This produces a soft contact, but it can only act on a particle that was already inside the boundary when the step was evaluated.
At a sufficient velocity, a particle can penetrate well past the boundary within a single timestep.

The second is a positional constraint.
After integration, any particle inside the boundary is projected back onto its surface, so none is ever rendered inside a core.
The detection is discrete, so a particle fast enough to cross the entire boundary in one step would still tunnel through, which the force softening and damping make unlikely at these speeds.

### Orbital and Boundary Forces
The particles share the mid-driven orbital force, and an inward force acts on any that exceed the outer radius.
Integration is identical to the cores, with the damping coefficient exposed:

$$\mathbf{v}_{new} = (\mathbf{v}_{old} + \mathbf{F}_{total}\,\Delta t)\,\max(0,\ 1 - \lambda\Delta t)$$

$$\lambda$$ also determines trail length.
A trail spans the distance covered over a fixed lifetime, so an overdamped system collapses its own trails.

**FIGURE 5:** Particle Simulation Zone. The core-influence group, its three uses, the force sum, the collision boundary and the final position correction.
The particle Simulation Zone, with one core-influence evaluation per core and the positional constraint after integration.
{: .figure-caption}

**FIGURE 6:** Close-up of particles passing around the cores, with attraction, repulsion and the collision boundary visible.
Particle trajectories deflecting around the cores and their collision boundaries.
{: .figure-caption}

## Trails and Filaments
The trails are reconstructed from simulation history.
Motion blur interpolates within the shutter interval of a single frame, so it can't represent a trajectory spanning several seconds.

### Position History
Each recorded sample carries two named attributes:

- `trail_id` - The ID of the source particle.
- `trail_time` - The scene time at which it was recorded.

At each step, the current particle positions are joined to the accumulated history, and samples older than the configured lifetime are deleted.
The result is a rolling buffer of positions, stored as unconnected vertices.

The trails and filaments are held in separate buffers, with lifetimes of 1.5 and 4 seconds.

### Decimating Before Accumulation
The first filament implementation accumulated all 1,500 trajectories and selected a subset when generating the curves.
That reduced the rendered geometry and left the simulation state untouched, with 97% of the buffer never reaching the output.

Moving the selection ahead of the accumulation keeps every thirtieth particle, or 50 trajectories.
At 24 FPS, the buffer sizes are:

| Buffer | Particles | Lifetime | Samples |
|---|---|---|---|
| Trails | 1,500 | 1.5 s | 54,000 |
| Filaments, decimated at render | 1,500 | 4 s | 144,000 |
| Filaments, decimated at input | 50 | 4 s | 4,800 |

Buffer size is the product of particle count, lifetime and frame rate, so the same settings at 60 FPS hold 2.5 times as many samples.

### Curve Generation
Mesh to Points converts the stored vertices to a point cloud.
Points to Curves then reconstructs the trajectories, with `trail_id` as the Curve Group ID and `trail_time` as the Weight that orders each group.

The resulting splines are set to Catmull-Rom, which interpolates every recorded position with a continuous tangent, and are evaluated at a reduced resolution.
A sine function of the spline parameter tapers the radius to zero at both ends, and Curve to Mesh sweeps a low-resolution Curve Circle along the result.

The trails resolve the motion of individual particles, and the filaments trace the large-scale structure of the field.

**FIGURE 7:** Trail and filament histories. The two simulation states, the age filter, and the early selection on the filament branch.
The two history buffers. The filament branch is decimated before accumulation.
{: .figure-caption}

**FIGURE 8:** Filament rendering branch. Mesh to Points, Points to Curves, Catmull-Rom, resolution, taper and Curve to Mesh.
Filament generation, from stored vertices to swept mesh.
{: .figure-caption}

## Materials and Shaders
Named attributes form the interface between Geometry Nodes and the shaders.
Store Named Attribute writes the band magnitudes to the geometry, and an Attribute node in each material reads them back to modulate emission strength or color.
The materials have no direct dependency on the audio.

Core emission follows the low bands, particle emission follows the high bands, and the filaments have an independent audio-driven intensity.

The attribute's domain determines how it's read.
The cores and particles are instanced, and their attributes are stored on the instancing points, so their Attribute nodes use the Instancer type.
The filaments are realized as mesh by Curve to Mesh, so theirs use Geometry.

The materials are emission shaders with separate base colors and intensity ranges.
The compositor applies Fog Glow, film grain, chromatic aberration and sensor noise.

Surface emission and halo are controlled independently.
Emission strength sets the radiance of the surface, and Fog Glow spreads it in screen space.
Widening the halo through emission strength alone drives the surface past the display range, where it clips toward white and loses its hue.

**FIGURE 9:** Named attributes feeding the shaders. One instanced core and one filament mesh, each beside its Attribute node.
Attribute lookup for an instanced core (Instancer) and a filament mesh (Geometry).
{: .figure-caption}

**FIGURE 10:** The same frame before and after the compositor.
Emission only (left), and with Fog Glow and image effects (right).
{: .figure-caption}

## Rendering and Performance
A Simulation Zone is recursive, with each frame's state depending on the last, so an arbitrary frame can't be evaluated without its full history.
This first surfaced in command-line renders, where the particles failed to update.
Baking both simulations to disk makes every frame independently addressable, and individual frames then render correctly from a fresh background process.

Long renders remain unstable.
Both the GUI and the command-line renderer terminate intermittently after anywhere from a few hundred to a couple thousand frames, in some cases with memory usage climbing beforehand.

Disabling the compositor improved one test, but later crashes without it ruled it out as the sole cause.
The remaining candidates are simulation cache retention and accumulated evaluated geometry. I haven't isolated which, but both are known issues in Blender 5.3 with pending pull requests at the time of this writing.

As a workaround, I used a Python script to split the frame range across several Blender processes, each of which releases its memory on exit. If any process failed to produce any frame within 2 minutes, it was terminated and a new process began where it left off, re-rendering the last frame to account for any incomplete render.
With the simulations baked, each process can start at any frame.

Decimating the filament buffer has been the most effective optimization so far.
Vertex count in the swept mesh is the product of spline resolution and profile resolution, so reducing both compounds the savings.

**FIGURE 11:** Full filament history against the sparse one, with sample counts or the Spreadsheet visible.
Filament buffer size with decimation at render (left) and at input (right).
{: .figure-caption}

## Next Steps
- **Transient-driven bursts** - The current mappings all follow band magnitude, which doesn't distinguish an onset from a sustained level. Detecting positive spectral flux per band would allow discrete radial impulses, particle releases and filament flares.
- **Visual modes** - Parameter presets for particle density, core behavior, force balance and color. The original's modes are undocumented, so these will be approximations.
- **Camera** - Movement, lock, freeze and reset controls.
- **Palettes** - Color selection and cycling, independent of the simulation.
- **Render stability** - Isolating the memory growth and establishing a reliable procedure for full-length renders.

Analysis, forces, history and shading are coupled only through named attributes, so the look can be revised without rebuilding the physics, and the physics without rewriting the materials.

## References
- [Robert Hodgin - Magnetosphere](https://roberthodgin.com/project/magnetosphere)
- [Robert Hodgin - Magnetosphere 2.0](https://roberthodgin.com/project/magnetosphere-2-0)
- [Blender 5.3 Manual - Sample Sound Frequencies](https://docs.blender.org/manual/en/5.3/modeling/geometry_nodes/utilities/sound/sample_sound_frequencies.html)
- [Blender 5.3 Manual - Simulation Zone](https://docs.blender.org/manual/en/5.3/modeling/geometry_nodes/simulation/simulation_zone.html)
- [Blender 5.3 Manual - Store Named Attribute](https://docs.blender.org/manual/en/5.3/modeling/geometry_nodes/attribute/store_named_attribute.html)
- [Blender 5.3 Manual - Attribute Node](https://docs.blender.org/manual/en/5.3/render/shader_nodes/input/attribute.html)
