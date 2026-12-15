---
title: "Kinematics: Motion in 1D, Relative Velocity & Projectile Motion"
description: "Complete JEE & NEET Kinematics notes covering calculus-based motion equations, graphs, river-boat relative motion, and projectile derivations with worked examples."
slug: "kinematics"
exam:
  - jee-main
  - jee-advanced
  - neet
subject: "physics"
chapter: "kinematics"
topic: "relative-motion"
level: "intermediate"
language: "en"
hindiVersion: "/hi/physics/kinematics/"
prerequisites:
  - "Basic Differentiation & Integration"
  - "Vector Addition & Resolution"
related:
  - "/chemistry/chemical-bonding/"
lastReviewed: "2026-12-02"
version: "1.0.0"
author: "Shivam"
reviewer: "Shivam"
sources:
  - "NCERT Physics Class XI, Part 1 — Motion in a Straight Line & Motion in a Plane"
  - "Verify chapter weightage & exclusions against current NTA JEE/NEET syllabus"
tags:
  - "kinematics"
  - "relative-motion"
  - "projectile-motion"
practiceSetId: "physics/kinematics"
status: "published"
changelog:
  - version: "1.0.0"
    date: "2026-12-02"
    note: "Initial published release covering 1D calculus kinematics, relative motion, and projectiles."
---

## Learning Objectives
After studying this chapter, you will be able to:
- Distinguish between distance vs. displacement and average speed vs. average velocity.
- Apply differential ($v = dx/dt$, $a = dv/dt = v\,dv/dx$) and integral forms when acceleration is non-uniform.
- Solve 1D and 2D relative motion problems (crossing trains, river-boat shortest path, rain-umbrella).
- Derive and apply time of flight, maximum height, range, and trajectory equation for projectiles.

## Core Concept: Calculus Kinematics in 1D

{% definition "Instantaneous Velocity & Acceleration" %}
If a particle's position along the $x$-axis is $x(t)$:
$$v = \frac{dx}{dt}, \qquad a = \frac{dv}{dt} = \frac{d^2 x}{dt^2} = v\frac{dv}{dx}$$
{% enddefinition %}

Notice the chain-rule identity $a = v\,\frac{dv}{dx}$: use it whenever acceleration is given as a function of **position** $a(x)$ rather than time $a(t)$.

{% note "When Do SUVAT Equations Apply?" %}
The three classic equations ($v = u + at$, $s = ut + \frac{1}{2}at^2$, $v^2 = u^2 + 2as$) hold **only when acceleration $a$ is strictly constant** in both magnitude and direction. If $a$ varies with $t$, $x$, or $v$, integrate directly from $a = dv/dt$ or $a = v\,dv/dx$.
{% endnote %}

### Graphical Interpretation
- Slope of the **$x$–$t$** graph at an instant equals instantaneous velocity $v$.
- Slope of the **$v$–$t$** graph equals instantaneous acceleration $a$.
- Signed area under the **$v$–$t$** graph gives **displacement** $\Delta x = \int v\,dt$, while total absolute area $\int |v|\,dt$ gives **distance**.

## Relative Motion (1D & 2D)

For two bodies $A$ and $B$ observed from a common inertial frame, the velocity of $A$ relative to $B$ is:
$$\vec{v}_{AB} = \vec{v}_A - \vec{v}_B$$

{% trick "Crossing Trains & Opposite Motion" %}
When two objects move directly **toward** each other at speeds $v_A$ and $v_B$, their closing speed is $v_A + v_B$. Remember to add **both** train lengths ($L_A + L_B$) for the total distance required to clear completely.
{% endtrick %}

### River-Boat Shortest Path vs. Minimum Time
Suppose a river of width $d$ flows with speed $v_r$ and a boat moves at speed $v_b$ ($> v_r$) relative to water, steered at angle $\theta$ upstream of the normal to the bank:
- **Minimum time to cross:** Steer perpendicular to the bank ($\theta = 0$), giving $t_{\min} = \frac{d}{v_b}$ with downstream drift $x = v_r t_{\min}$.
- **Shortest path (zero drift):** Cancel the river flow using $v_b \sin\theta = v_r$, leaving perpendicular component $v_\perp = \sqrt{v_b^2 - v_r^2}$ and crossing time:
$$t_{\text{shortest}} = \frac{d}{\sqrt{v_b^2 - v_r^2}}$$

## Projectile Motion Derivation

<figure>
  <img src="/img/notes/projectile-geometry.svg" alt="Ground-to-ground projectile trajectory showing range R, maximum height H, and horizontal velocity u cos theta" width="380" height="180" loading="lazy">
  <figcaption>Figure 1: Ground-to-ground projectile resolved into independent horizontal ($a_x = 0$) and vertical ($a_y = -g$) motions.</figcaption>
</figure>

Project a particle from $(0, 0)$ with speed $u$ at angle $\theta$ to the horizontal. Resolve initial velocity into $u_x = u\cos\theta$ and $u_y = u\sin\theta$.

1. **Horizontal motion ($a_x = 0$):** $x(t) = (u\cos\theta)\,t$
2. **Vertical motion ($a_y = -g$):** $y(t) = (u\sin\theta)\,t - \frac{1}{2}gt^2$

Setting $y(T) = 0$ (for $T > 0$) yields **Time of Flight**:
$$T = \frac{2u\sin\theta}{g}$$

At the peak, $v_y = 0$, giving **Maximum Height**:
$$H = \frac{u^2\sin^2\theta}{2g}$$

Multiplying constant horizontal speed by $T$ yields **Horizontal Range**:
$$R = (u\cos\theta)T = \frac{u^2\sin 2\theta}{g}$$

Eliminating $t = \frac{x}{u\cos\theta}$ gives the **Equation of Trajectory**:
$$y = x\tan\theta - \frac{gx^2}{2u^2\cos^2\theta} = x\tan\theta\left(1 - \frac{x}{R}\right)$$

{% formula "Core Projectile Summary" %}
$$T = \frac{2u\sin\theta}{g}, \qquad H = \frac{u^2\sin^2\theta}{2g}, \qquad R = \frac{u^2\sin 2\theta}{g}$$
{% endformula %}

{% interactive "projectile-sim", "Interactive Projectile Motion Lab" %}

## Worked Examples

{% example "Example 1: Variable Acceleration" %}
A particle starts from rest at $x = 0$ at $t = 0$ with acceleration $a(t) = (6t - 2)\text{ m/s}^2$. Find its displacement at $t = 2\text{ s}$.

{% solution "Show Step-by-Step Solution" %}
Integrate acceleration with $v(0) = 0$:
$$v(t) = \int_0^t (6\tau - 2)\,d\tau = 3t^2 - 2t$$
Integrate velocity with $x(0) = 0$:
$$x(t) = \int_0^t (3\tau^2 - 2\tau)\,d\tau = t^3 - t^2$$
At $t = 2\text{ s}$:
$$x(2) = 2^3 - 2^2 = 4\text{ m}$$
{% endsolution %}
{% endexample %}

{% example "Example 2: Harmonic Mean Average Speed" %}
A vehicle covers the first half of a straight journey at $40\text{ km/h}$ and the second half at $65\text{ km/h}$. Find its average speed.

{% solution "Show Step-by-Step Solution" %}
Let total distance be $2d$. Total time is $t = \frac{d}{40} + \frac{d}{65}$:
$$v_{\text{avg}} = \frac{2d}{d\left(\frac{1}{40} + \frac{1}{65}\right)} = \frac{2 \times 40 \times 65}{40 + 65} = \frac{5200}{105} \approx 49.52\text{ km/h}$$
{% endsolution %}
{% endexample %}

## Common Mistakes

{% warning "Top 3 Kinematics Traps" %}
1. **Using $\frac{v_1 + v_2}{2}$ for equal distances:** Arithmetic mean applies to equal **time intervals**; equal **distances** require the harmonic mean $\frac{2v_1v_2}{v_1+v_2}$.
2. **Assuming $v = 0$ at maximum projectile height:** Only $v_y = 0$; horizontal velocity $v_x = u\cos\theta$ remains non-zero (unless $\theta = 90^\circ$).
3. **Confusing distance with displacement** when velocity reverses sign inside the interval.
{% endwarning %}

## Quick Revision & Formula Sheet

| Quantity | Formula | Condition |
| :--- | :--- | :--- |
| Instantaneous $a$ | $a = \frac{dv}{dt} = v\frac{dv}{dx}$ | Always valid in 1D |
| Equal-distance $v_{\text{avg}}$ | $\frac{2v_1 v_2}{v_1 + v_2}$ | Two equal distances |
| Shortest river crossing | $t = \frac{d}{\sqrt{v_b^2 - v_r^2}}$ | $v_b > v_r$, zero drift |
| Projectile range $R$ | $\frac{u^2 \sin 2\theta}{g}$ | Level ground, no drag |
| Trajectory form | $y = x\tan\theta\left(1 - \frac{x}{R}\right)$ | Level ground |
