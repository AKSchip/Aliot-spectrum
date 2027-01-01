# EcoTech CoralLab → Aliot (Beta.7 candidate)

## Source programs
EcoTech / Reef Wholesale, *CoralLab – Spectrum and PAR* (2016), pages 7–9:
https://ecotechmarine.com/wp-content/uploads/2016/07/ReefWholesale_CoralLab.pdf

| Program | UV | B | RB | W | G | R | Page |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| SPS AB+ | 100 | 100 | 100 | 24 | 24 | 24 | 7 |
| SPS PHX14 | 100 | 100 | 100 | 24 | 17 | 30 | 8 |
| LPS/Soft | 100 | 100 | 100 | 15 | 20 | 25 | 9 |

Original fixture: XR30w G3 Pro. The diagrams give the channel positions and 100% point intensity; the downloadable schedules were saved at 50% schedule intensity. Each documented photoperiod is 1 h ramp-up + 7 h plateau + 1 h ramp-down (9 h). Exact clock start, moonlight, interpolation and exported file bytes are not verified; the public chart uses relative time and linear power ramps from zero. The original paper does not supply measured per-program spectral power distribution arrays. No original G3 spectrum or exact modern Mobius export is claimed.

The G5 guide describes Blue all-color-channel operation at 100% with overall intensity adjustment; manufacturer source:
https://ecotechmarine.com/wp-content/uploads/2020/05/Radion_g5_lighting_guide.pdf
https://support.ecotechmarine.com/hc/en-us/articles/360046417233-Radion-G5-Pro-vs-Blue-Which-should-I-buy

For the G6 Blue all-channel reference, see the BRS setup guide (secondary source; not a verified model-specific Mobius export):
https://www.bulkreefsupply.com/content/post/setup-guide-ecotech-marine-radion

## Calculated variants

The original three programs are projected via each supported Pro model, mapping historical UV to modern UV and Violet; B/RB to Blue/RoyalBlue; W to both white channels; G/R to Green/Red. This is a transparent modelling assumption. The G5/G6 Blue AB+ references use all model channels at 100%, not the six historical channel percentages. PHX14 and LPS/Soft are not projected onto Blue because the historical green/white channel semantics differ.

The existing approved Radion manual models (grade C, calculated/estimated rather than measured matching presets) and V1 calculator, balance 0, were used unchanged. SDK release 4.0.0-beta.7, commit `d9d48e97b6611c7d5eee9ed867f66b8f9d1074a9`. All source curves and Aliot curves are normalized to equal area; full-resolution comparison (380–729 nm, 1 nm grid) used for TV, display sampled every 2 nm plus final endpoint. The TV result is a difference of calculated relative spectral shapes, not a validation against measured G3 SPD.

For each profile, the maximum shape-preserving model wattage was calculated using SDK `scaleSpectrumLevels`; the 50% option targets half that continuous model wattage, with normal integer rounding of the 13 channels. It does not claim equivalent Radion brightness, radiometric power or PAR. At 100% the feasible peak can be well below 98 W because a channel saturates. Both the model and table power ceilings are ≤98 W.

| Profile | Model | 50% Aliot model W | 100% Aliot model W | TV at 100% |
| --- | --- | ---: | ---: | ---: |
| SPS AB+ | G5_Pro | 30.6 | 61.3 | 7.31% |
| SPS AB+ | G6_Pro | 24.4 | 49.0 | 6.03% |
| SPS AB+ | G5_Blue | 21.7 | 43.5 | 7.16% |
| SPS AB+ | G6_Blue | 20.7 | 41.4 | 6.48% |
| SPS PHX14 | G5_Pro | 30.8 | 61.6 | 7.54% |
| SPS PHX14 | G6_Pro | 24.4 | 49.2 | 6.10% |
| LPS/Soft | G5_Pro | 30.4 | 60.7 | 6.88% |
| LPS/Soft | G6_Pro | 24.1 | 48.1 | 5.36% |


## UI and checks
Library collection selector separates WWC and EcoTech CoralLab. CoralLab contains eight variants, with 50% / 100% power and four time nodes each. The comparison chart is shown for the plateau of the selected power option. The schedule has both an offline plot and separately selectable nodes; channel values and the plotted spectrum are precomputed outputs, not client-side private SDK. The start/end nodes are off; the calculator receives the exact chosen Aliot levels and plateau Radion channel recipe for shape comparison. It needs the existing Beta API for editing/online comparison.

Checks run locally: eight profiles, 16 power variants, 64 points, both wattage limits, all plotted spectrum samples vs SDK, TV, group navigation and application via VM simulation; WWC regression 46 points passed. Browser visual/mobile E2E cannot run in the current environment: Chromium launcher exists but its executable is missing. These are candidate changes only; no published release or server change. 
