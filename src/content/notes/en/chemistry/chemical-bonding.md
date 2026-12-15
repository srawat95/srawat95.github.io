---
title: "Chemical Bonding: VSEPR Theory, Dipole Moment & Molecular Orbital Theory"
description: "JEE & NEET Chemistry notes on hybridization, VSEPR molecular shapes, NH3 vs NF3 dipole moment, and MOT bond order & magnetism using mhchem."
slug: "chemical-bonding"
exam:
  - jee-main
  - jee-advanced
  - neet
subject: "chemistry"
chapter: "chemical-bonding"
topic: "vsepr-hybridization"
level: "intermediate"
language: "en"
prerequisites:
  - "Atomic Orbitals & Electronic Configuration"
related:
  - "/physics/kinematics/"
lastReviewed: "2026-12-02"
version: "1.0.0"
author: "Shivam"
reviewer: "Shivam"
sources:
  - "NCERT Chemistry Class XI, Part 1 — Chemical Bonding and Molecular Structure"
  - "Verify chapter weightage & exclusions against current NTA JEE/NEET syllabus"
tags:
  - "chemical-bonding"
  - "vsepr"
  - "mot"
practiceSetId: "chemistry/chemical-bonding"
status: "published"
changelog:
  - version: "1.0.0"
    date: "2026-12-02"
    note: "Initial published release covering VSEPR, dipole moments, and Molecular Orbital Theory."
---

## Learning Objectives
After studying this chapter, you will be able to:
- Determine steric number, hybridization, and 3D molecular geometry using VSEPR theory.
- Predict relative dipole moments by vector addition of bond dipoles and lone-pair dipoles.
- Write molecular orbital configurations (with and without $2s$-$2p$ mixing) to compute bond order and magnetic behaviour.

## VSEPR Theory & Steric Number

{% definition "Steric Number (SN)" %}
For a central atom $A$ bonded to $n$ atoms with $l$ lone pairs:
$$\text{SN} = (\text{number of }\sigma\text{ bonds}) + (\text{number of lone pairs})$$
Note that $\pi$ bonds do **not** contribute to the steric number.
{% enddefinition %}

### Electron Geometry vs. Molecular Geometry

| SN | Hybridization | Lone Pairs | Molecular Geometry | Example |
| :--- | :--- | :--- | :--- | :--- |
| $4$ | $sp^3$ | $0$ | Tetrahedral | $\ce{CH4}$ |
| $4$ | $sp^3$ | $1$ | Trigonal pyramidal | $\ce{NH3}$ |
| $4$ | $sp^3$ | $2$ | Bent / V-shaped | $\ce{H2O}$ |
| $5$ | $sp^3d$ | $1$ | See-saw | $\ce{SF4}$ |
| $5$ | $sp^3d$ | $2$ | T-shaped | $\ce{ClF3}$ |
| $5$ | $sp^3d$ | $3$ | Linear | $\ce{ICl2-}$ |
| $6$ | $sp^3d^2$ | $2$ | Square planar | $\ce{XeF4}$ |

{% trick "Lone-Pair Placement in $\text{SN}=5$" %}
In a trigonal bipyramid ($sp^3d$), lone pairs **always** occupy equatorial positions first (only two $90^\circ$ repulsions instead of three at axial sites). That is why $\ce{SF4}$ is see-saw, $\ce{ClF3}$ is T-shaped, and $\ce{ICl2-}$ is linear.
{% endtrick %}

{% interactive "vsepr-explorer", "Interactive VSEPR Geometry & Dipole Explorer" %}

## Dipole Moment & Polarity ($\ce{NH3}$ vs. $\ce{NF3}$)

The net dipole moment $\vec{\mu}_{\text{net}}$ is the **vector sum** of all bond dipoles and lone-pair orbital dipoles:
- In $\ce{NH3}$, nitrogen is more electronegative than hydrogen. Each $\ce{N-H}$ bond dipole points toward $\ce{N}$, **reinforcing** the upward lone-pair dipole ($\mu \approx 1.47\text{ D}$).
- In $\ce{NF3}$, fluorine is more electronegative than nitrogen. Each $\ce{N-F}$ bond dipole points toward $\ce{F}$, **opposing** the lone-pair dipole ($\mu \approx 0.24\text{ D}$).

## Molecular Orbital Theory (MOT)

When atomic orbitals combine, bonding ($\sigma, \pi$) and antibonding ($\sigma^*, \pi^*$) molecular orbitals form.

{% note "Crucial $2s$-$2p$ Mixing Split" %}
- **For $Z \le 7$ ($\ce{B2}, \ce{C2}, \ce{N2}$):** Due to $2s$-$2p$ mixing, degenerate $\pi_{2p_x} = \pi_{2p_y}$ sit **below** $\sigma_{2p_z}$:
  $$\sigma_{1s} < \sigma_{1s}^* < \sigma_{2s} < \sigma_{2s}^* < (\pi_{2p_x} = \pi_{2p_y}) < \sigma_{2p_z} < (\pi_{2p_x}^* = \pi_{2p_y}^*) < \sigma_{2p_z}^*$$
- **For $Z \ge 8$ ($\ce{O2}, \ce{F2}, \ce{Ne2}$):** $\sigma_{2p_z}$ lies **below** $(\pi_{2p_x} = \pi_{2p_y})$.
{% endnote %}

{% formula "Bond Order Formula" %}
$$\text{Bond Order (BO)} = \frac{N_b - N_a}{2}$$
where $N_b$ is total electrons in bonding MOs and $N_a$ is total electrons in antibonding MOs.
{% endformula %}

## Worked Examples

{% example "Example 1: Magnetic Behaviour of $\ce{B2}$" %}
Determine whether $\ce{B2}$ is paramagnetic or diamagnetic in its ground state.

{% solution "Show Step-by-Step Solution" %}
$\ce{B2}$ has $5 + 5 = 10$ electrons. Because $Z = 5 \le 7$, use the $2s$-$2p$ mixed ordering:
$$(\sigma_{1s})^2 (\sigma_{1s}^*)^2 (\sigma_{2s})^2 (\sigma_{2s}^*)^2 (\pi_{2p_x}^1 = \pi_{2p_y}^1)$$
By Hund's rule, the last two electrons stay unpaired in degenerate $\pi_{2p}$ orbitals. Hence, $\ce{B2}$ is **paramagnetic** with $\text{BO} = \frac{6 - 4}{2} = 1$.
{% endsolution %}
{% endexample %}

{% example "Example 2: Bond Order of $\ce{N2+}$" %}
Calculate the bond order of $\ce{N2+}$.

{% solution "Show Step-by-Step Solution" %}
$\ce{N2}$ has $14$ electrons ($\text{BO} = 3$). Removing $1$ electron to form $\ce{N2+}$ ($13$ electrons) removes an electron from the bonding $\sigma_{2p_z}$ HOMO:
$$\text{BO} = \frac{9 - 4}{2} = 2.5$$
{% endsolution %}
{% endexample %}

## Common Mistakes

{% warning "Frequent MOT & VSEPR Mistakes" %}
1. **Using $\ce{O2}$ MO ordering for $\ce{B2}$ or $\ce{C2}$:** That incorrectly predicts $\ce{B2}$ to be diamagnetic and $\ce{C2}$ to have a $\sigma$ double bond (actually $\ce{C2}$ has two $\pi$ bonds!).
2. **Counting $\pi$ bonds in steric number:** $\ce{SO2}$ has two $\sigma$ bonds, one lone pair, and $\pi$ bonds $\rightarrow \text{SN} = 3$ ($sp^2$, bent), not $\text{SN} = 4$.
{% endwarning %}

## Quick Revision & Formula Sheet
- **Isoelectronic shortcut ($14\text{ e}^-$ species):** $\ce{N2}, \ce{CO}, \ce{CN-}, \ce{NO+}$ all have $\text{BO} = 3$.
- **Adding/removing 1 electron from $14\text{ e}^-$:** Bond order drops by $0.5$ per electron away from $14$ ($\ce{N2+} \rightarrow 2.5$, $\ce{O2+} \rightarrow 2.5$, $\ce{O2} \rightarrow 2.0$, $\ce{O2-} \rightarrow 1.5$, $\ce{O2^{2-}} \rightarrow 1.0$).
- **Higher bond order $\implies$ shorter bond length and higher bond dissociation energy** (for comparable species).
