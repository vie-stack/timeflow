| measure (median of 3, CPU 10x slower, Chrome 53 build) | canvas      | dom         |
| ------------------------------------------------------ | ----------- | ----------- |
| first screen (ms from navigation)                      | 636.9       | 214.4       |
| scroll time 1500 px/s: fps                             | 59.8        | 60          |
| p95 frame (ms)                                         | 16.8        | 16.7        |
| dropped frames                                         | 1           | 0           |
| main thread per frame: mean / p95 (ms)                 | 3.44 / 10.9 | 2.11 / 8.8  |
| most programs made                                     | 138         | 138         |
| scroll channels 1200 px/s: fps                         | 59.8        | 59.8        |
| p95 frame (ms)                                         | 16.7        | 16.8        |
| dropped frames                                         | 1           | 1           |
| main thread per frame: mean / p95 (ms)                 | 4.41 / 14.8 | 3.05 / 12.7 |
| fast time scroll 6000 px/s: fps                        | 60          | 60          |
| p95 frame (ms)                                         | 16.7        | 16.7        |
| dropped frames                                         | 0           | 0           |
| main thread per frame: mean / p95 (ms)                 | 4.97 / 11.1 | 3.68 / 10.7 |
| focus move, key to its frame drawn: median / p95 (ms)  | 16.3 / 31.4 | 9.8 / 24.2  |
| key to the next frame's start: median / p95 (ms)       | 25.8 / 37   | 25.8 / 38.2 |
| held Down (30 keys/s): fps                             | 60          | 60          |
| dropped frames                                         | 0           | 0           |
| main thread per frame: mean / p95 (ms)                 | 4.76 / 8.7  | 3.62 / 8.5  |
| held Right (30 keys/s): fps                            | 60          | 60          |
| dropped frames                                         | 0           | 0           |
| main thread per frame: mean / p95 (ms)                 | 4.6 / 7.6   | 4.82 / 8.1  |
| JS heap after start (MB)                               | 4.5         | 1.2         |
| JS heap after scrolling (MB)                           | 7           | 2.6         |
| JS heap at end (MB)                                    | 8.9         | 3.3         |
| renderer process RSS at end (MB)                       | 694         | 631         |
| GPU process RSS at end (MB)                            | 125         | 110         |
| all Chrome processes RSS (MB)                          | 1174        | 1076        |

refresh 16.7 ms, GPU: ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)
