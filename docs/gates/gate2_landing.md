# Gate 2: Landing

Label: position of the first victim damaged by the same player's same ability within 6 s of the cast (victim position is GRID's 2D position at the damage event, which can lag). Casts: 5 Hz series, quality ok, speed any. Model: gradient boosting on height, pitch, speed, horizontal aim magnitude, map; leave-game-out 5-fold. Baseline: that ability's median distance. Bearing error is the angle between the aim direction and the direction to the victim.

## Game Changers (primary)

| Ability | Casts | Labelled | Coverage | Games | Median bearing err (deg) | Median distance (cm) | MAE model | MAE baseline | MAE gain | Pass |
|---|---|---|---|---|---|---|---|---|---|---|
| shock-bolt | 25939 | 4307 | 17% | 871 | 7.8 | 2157 | 588 | 736 | 20% | no |
| paint-shells | 14141 | 3895 | 28% | 601 | 10.2 | 2334 | 619 | 697 | 11% | no |
| snake-bite | 13215 | 3590 | 27% | 805 | 8.1 | 2180 | 513 | 809 | 37% | yes |
| hunter's-fury | 3479 | 1977 | 57% | 855 | 8.0 | 4064 | 977 | 997 | 2% | no |
| guided-salvo | 19494 | 1721 | 9% | 384 | 19.8 | 2816 | 822 | 825 | 0% | no |
| showstopper | 2370 | 1100 | 46% | 515 | 30.4 | 2025 | 734 | 736 | 0% | no |
| frag-ment | 4160 | 868 | 21% | 286 | 6.8 | 1989 | 458 | 637 | 28% | yes |
| aftershock | 10902 | 749 | 7% | 411 | 5.3 | 2021 | 598 | 649 | 8% | no |
| nanoswarm | 15308 | 742 | 5% | 325 | 7.3 | 2323 | 506 | 777 | 35% | yes |
| hot-hands | 3513 | 706 | 20% | 197 | 7.2 | 2040 | 372 | 582 | 36% | yes |
| razorvine | 20465 | 596 | 3% | 329 | 9.1 | 2521 | 583 | 801 | 27% | yes |
| incendiary | 3107 | 551 | 18% | 186 | 7.5 | 2296 | 496 | 793 | 37% | yes |
| blaze | 2370 | 337 | 14% | 145 | 8.4 | 1459 | 393 | 392 | -0% | no |
| orbital-strike | 817 | 336 | 41% | 165 | 21.1 | 2915 | 1001 | 940 | -7% | no |
| special-delivery | 6182 | 322 | 5% | 105 | 7.5 | 1887 | 577 | 678 | 15% | no |
| mosh-pit | 957 | 259 | 27% | 73 | 8.1 | 2136 | 500 | 665 | 25% | no |
| boom-bot | 9221 | 221 | 2% | 179 | 17.3 | 1507 | 577 | 543 | -6% | no |
| armageddon | 1346 | 189 | 14% | 151 | 21.0 | 3119 | 976 | 945 | -3% | no |
| trailblazer | 5426 | 164 | 3% | 115 | 52.5 | 2118 | 1373 | 1524 | 10% | no |
| blast-pack | 17113 | 80 | 0% | 61 | 13.5 | 1212 | 352 | 433 | 19% | no |
| turret | 18518 | 51 | 0% | 40 | 22.7 | 2544 | 638 | 700 | 9% | no |
| meddle | 975 | 38 | 4% | 30 | 11.8 | 2111 | 799 | 641 | -25% | no |
| trapwire | 41769 | 14 | 0% | 14 | 10.0 | 1654 | - | - | - | no |

Abilities passing: 6 of 23 (snake-bite, frag-ment, nanoswarm, hot-hands, razorvine, incendiary).

## All 5 Hz series

| Ability | Casts | Labelled | Coverage | Games | Median bearing err (deg) | Median distance (cm) | MAE model | MAE baseline | MAE gain | Pass |
|---|---|---|---|---|---|---|---|---|---|---|
| shock-bolt | 27642 | 4627 | 17% | 926 | 7.9 | 2167 | 592 | 734 | 19% | no |
| paint-shells | 15284 | 4233 | 28% | 644 | 10.3 | 2347 | 619 | 695 | 11% | no |
| snake-bite | 14628 | 3950 | 27% | 873 | 8.0 | 2190 | 516 | 807 | 36% | yes |
| hunter's-fury | 3697 | 2093 | 57% | 902 | 7.8 | 4081 | 975 | 993 | 2% | no |
| guided-salvo | 19806 | 1742 | 9% | 392 | 20.0 | 2816 | 818 | 824 | 1% | no |
| showstopper | 2564 | 1203 | 47% | 556 | 30.6 | 2031 | 716 | 731 | 2% | no |
| frag-ment | 4381 | 915 | 21% | 304 | 6.8 | 1982 | 457 | 643 | 29% | yes |
| nanoswarm | 16741 | 787 | 5% | 347 | 7.3 | 2327 | 511 | 793 | 36% | yes |
| aftershock | 11148 | 762 | 7% | 421 | 5.3 | 2021 | 614 | 647 | 5% | no |
| hot-hands | 3534 | 712 | 20% | 198 | 7.2 | 2040 | 373 | 583 | 36% | yes |
| razorvine | 21798 | 643 | 3% | 350 | 9.1 | 2512 | 572 | 791 | 28% | yes |
| incendiary | 3184 | 561 | 18% | 190 | 7.5 | 2296 | 501 | 797 | 37% | yes |
| orbital-strike | 840 | 347 | 41% | 169 | 20.9 | 2896 | 969 | 934 | -4% | no |
| blaze | 2392 | 343 | 14% | 146 | 8.5 | 1460 | 394 | 392 | -1% | no |
| special-delivery | 6311 | 322 | 5% | 105 | 7.5 | 1887 | 577 | 678 | 15% | no |
| mosh-pit | 1037 | 277 | 27% | 82 | 8.1 | 2118 | 497 | 667 | 25% | yes |
| boom-bot | 10000 | 239 | 2% | 194 | 18.4 | 1500 | 583 | 557 | -5% | no |
| armageddon | 1367 | 189 | 14% | 151 | 21.0 | 3119 | 976 | 945 | -3% | no |
| trailblazer | 5577 | 167 | 3% | 117 | 52.5 | 2118 | 1438 | 1503 | 4% | no |
| blast-pack | 18426 | 84 | 0% | 64 | 13.5 | 1215 | 381 | 439 | 13% | no |
| turret | 20125 | 51 | 0% | 40 | 22.7 | 2544 | 638 | 700 | 9% | no |
| meddle | 987 | 39 | 4% | 31 | 11.6 | 2124 | 815 | 633 | -29% | no |
| trapwire | 43683 | 15 | 0% | 15 | 10.0 | 1701 | - | - | - | no |

Abilities passing: 7 of 23 (snake-bite, frag-ment, nanoswarm, hot-hands, razorvine, incendiary, mosh-pit).

