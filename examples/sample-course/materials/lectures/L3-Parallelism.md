# Lecture 3: Parallelism

## Speedup and Amdahl's law
Speedup is the old running time divided by the new one. Amdahl's law says the serial fraction of a program caps the speedup: if 10% of the work is serial, no number of workers gets past a speedup of 10.

## Task parallelism and data parallelism
Task parallelism runs different tasks of a task graph at the same time; data parallelism runs the same operation on different shards of the data. MapReduce is data parallelism: a map phase works on each shard, a shuffle moves records with the same key together, and a reduce phase combines them.

## Stragglers
The slowest worker decides when a data-parallel stage ends. A straggler can come from a skewed shard, a busy machine or a slow disk, and the usual fix is to split the work into more, smaller tasks.
