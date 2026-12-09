# Lecture 2: Processes and threads

## Processes
The operating system runs each program as a process with its own address space. A context switch saves the registers of one process and restores another, which costs microseconds and flushes useful state out of the cache.

## Threads
Threads share one address space, so they communicate through memory instead of messages. Shared memory is fast but needs a lock or another synchronization primitive whenever two threads write the same data; a race condition happens when they do not.

## Scheduling
The scheduler decides which process or thread runs next. A CPU-bound task uses its whole time slice; an I/O-bound task blocks on the disk or the network and gives the CPU back early.
