# Lecture 1: Caches and locality

## Why memory is a hierarchy
Registers are fast and tiny, DRAM is large and slow, and the cache sits between them. A cache keeps recently used cache lines close to the CPU so that the next access is a cache hit instead of a trip to DRAM. The hit rate decides how fast a program really runs: a loop with a 99% hit rate can be ten times faster than the same loop with a 90% hit rate.

## Spatial and temporal locality
Spatial locality means that after reading one address, a program soon reads the addresses next to it. Temporal locality means it soon reads the same address again. A cache line holds 64 bytes, so a stride of one element uses every byte the cache brings in, while a large stride wastes most of each cache line.

## Row-major traversal
A two-dimensional array in C is stored in row-major order. Walking it row by row follows memory and has good spatial locality; walking it column by column jumps a whole row each step, so almost every access is a cache miss. The arithmetic is identical; only the access pattern changes.
