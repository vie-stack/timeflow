| measure (median of 3, CPU 4x slower, Chrome 53 build) | canvas      | dom         |
| ----------------------------------------------------- | ----------- | ----------- |
| first screen (ms from navigation)                     | 322.5       | 98.1        |
| scroll time 1500 px/s: fps                            | 60          | 60          |
| p95 frame (ms)                                        | 16.8        | 16.8        |
| dropped frames                                        | 0           | 0           |
| main thread per frame: mean / p95 (ms)                | 1.43 / 4.6  | 0.8 / 3.7   |
| most programs made                                    | 138         | 138         |
| scroll channels 1200 px/s: fps                        | 60          | 60          |
| p95 frame (ms)                                        | 16.8        | 16.7        |
| dropped frames                                        | 0           | 0           |
| main thread per frame: mean / p95 (ms)                | 1.76 / 5.8  | 1.28 / 5.2  |
| fast time scroll 6000 px/s: fps                       | 60          | 60          |
| p95 frame (ms)                                        | 16.7        | 16.8        |
| dropped frames                                        | 0           | 0           |
| main thread per frame: mean / p95 (ms)                | 2.04 / 5.2  | 1.67 / 4.6  |
| focus move, key to its frame drawn: median / p95 (ms) | 8.9 / 22.2  | 7.4 / 19.9  |
| key to the next frame's start: median / p95 (ms)      | 22.8 / 38.3 | 23.7 / 35.7 |
| held Down (30 keys/s): fps                            | 60          | 60          |
| dropped frames                                        | 0           | 0           |
| main thread per frame: mean / p95 (ms)                | 1.73 / 3.7  | 1.73 / 3.9  |
| held Right (30 keys/s): fps                           | 60          | 60          |
| dropped frames                                        | 0           | 0           |
| main thread per frame: mean / p95 (ms)                | 1.91 / 3.3  | 2.36 / 3.9  |
| JS heap after start (MB)                              | 4.5         | 1.2         |
| JS heap after scrolling (MB)                          | 7           | 2.6         |
| JS heap at end (MB)                                   | 8.9         | 3.3         |
| renderer process RSS at end (MB)                      | 692         | 631         |
| GPU process RSS at end (MB)                           | 124         | 110         |
| all Chrome processes RSS (MB)                         | 1174        | 1097        |

refresh 16.7 ms, GPU: ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)
