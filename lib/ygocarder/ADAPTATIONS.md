# YGO Carder renderer

Source: https://github.com/lauqerm/ygocarder
Snapshot: e43af1f15cba77bb666770e6fbd09e5bd2d5c363
Author: lauqerm. Templates: Grezar, 9558able, SlackerMagician and icycatelf.
The upstream README explicitly permits forks with attribution; see UPSTREAM.md.
Resources are supplied unmodified. Original artwork and trademarks remain the
property of their owners. This project is for personal deck tests.

Adaptations: the rendering hook reads a per-card React context instead of the
upstream global editor store. The util entry point exposes only rendering helpers.
Rendering failures propagate so incomplete cards cannot be exported.
The French adapter and print workflow live in src/, outside the renderer.
