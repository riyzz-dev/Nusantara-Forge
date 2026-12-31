import React from "react";
// Static layered volcanic landscape. No network, canvas loop or external assets.
function art() {
  let seed = 911;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function ridge(points: number[][], rough: number) {
    let path = "M0 940";
    for (let i = 1; i < points.length; i++) {
      const [a, y] = points[i - 1],
        [b, z] = points[i];
      for (let x = a; x < b; x += 3) {
        const v =
          y +
          ((z - y) * (x - a)) / (b - a) +
          rough *
            (rand() - 0.5 + Math.sin(x / 7) * 0.24 + Math.sin(x / 21) * 0.42);
        path += "L" + x + " " + Math.round(v);
      }
    }
    return path + "L1600 940Z";
  }
  const back = ridge(
    [
      [0, 335],
      [340, 420],
      [511, 339],
      [685, 410],
      [950, 480],
      [1140, 414],
      [1350, 365],
      [1600, 300],
    ],
    10,
  );
  const peak = ridge(
    [
      [0, 421],
      [238, 445],
      [429, 389],
      [510, 344],
      [588, 295],
      [617, 298],
      [636, 286],
      [669, 294],
      [785, 388],
      [895, 431],
      [1015, 466],
      [1250, 472],
      [1450, 399],
      [1600, 356],
    ],
    7,
  );
  const near = ridge(
    [
      [0, 284],
      [155, 347],
      [262, 414],
      [520, 500],
      [655, 526],
      [803, 561],
      [924, 577],
      [1080, 556],
      [1240, 475],
      [1390, 428],
      [1600, 310],
    ],
    14,
  );
  const shore = ridge(
    [
      [0, 400],
      [240, 495],
      [394, 527],
      [480, 558],
      [605, 581],
      [659, 597],
      [903, 610],
      [1180, 570],
      [1320, 490],
      [1490, 467],
      [1600, 404],
    ],
    13,
  );
  return (
    <svg
      className="island"
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#124364" />
          <stop offset=".28" stopColor="#75b7c2" />
          <stop offset=".50" stopColor="#f4b99d" />
          <stop offset=".68" stopColor="#ffc29e" />
        </linearGradient>
        <linearGradient id="mount" x2="0" y2="1">
          <stop stopColor="#30546d" />
          <stop offset=".48" stopColor="#d4ada2" />
        </linearGradient>
        <linearGradient id="lake" x2="0" y2="1">
          <stop stopColor="#f9c498" />
          <stop offset=".15" stopColor="#85aeb8" />
          <stop offset=".67" stopColor="#245577" />
          <stop offset="1" stopColor="#0e354a" />
        </linearGradient>
        <radialGradient id="glow">
          <stop stopColor="#ffe4b0" />
          <stop offset=".45" stopColor="#ffd791" stopOpacity=".49" />
          <stop offset="1" stopColor="#ffd4b1" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="side">
          <stop stopColor="#05273c" stopOpacity=".76" />
          <stop offset=".48" stopColor="#12354c" stopOpacity="0" />
          <stop offset="1" stopColor="#052441" stopOpacity=".15" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0H1600V900H0Z" />
      <circle cx="991" cy="385" r="400" fill="url(#glow)" />
      <circle cx="991" cy="385" r="59" fill="#fffbd8" />
      {Array.from({ length: 43 }, (_, i) => (
        <ellipse
          key={i}
          cx={rand() * 1600}
          cy={140 + rand() * 318}
          rx={20 + rand() * 270}
          ry={rand() * 3}
          opacity={rand() * 0.22}
          fill="#fff1da"
        />
      ))}
      <path fill="#ad94a0" d={back} />
      <path fill="url(#mount)" d={peak} />
      <path
        fill="#f1be9e"
        opacity=".28"
        d="M636 287L667 294 786 389 907 438 813 421 738 381 750 395 697 360 662 315 681 349 632 303 590 319Z"
      />
      <path fill="#436681" opacity=".86" d={near} />
      <path d={shore} fill="#214f64" />
      <path fill="url(#lake)" d="M0 579H1600V900H0Z" />
      {Array.from({ length: 490 }, (_, i) => {
        const h = rand() * 315,
          x = i % 2 ? rand() * 1600 : 991 + (rand() - 0.5) * (125 + h);
        return (
          <rect
            key={i}
            x={x}
            y={580 + h}
            width={rand() * (22 + h / 7)}
            height={1 + rand() * 2}
            opacity={rand() * (i % 2 ? 0.22 : 0.69) * (1 - h / 355)}
            fill={i % 2 ? "#123c51" : "#ffdfb3"}
          />
        );
      })}
      <path
        d="M0 435L304 522 511 562 569 589 740 608 793 619H0M1600 364L1345 521 1220 549 1186 568 1085 587H1600"
        fill="#16465a"
      />
      <path
        d="M0 490L288 585 415 608 487 663 689 682 711 697H0M1600 411L1420 532 1300 596 1178 643 1119 666H1600"
        fill="#10394c"
      />
      <path
        fill="#0a2639"
        d={ridge(
          [
            [0, 560],
            [157, 628],
            [321, 714],
            [500, 796],
            [840, 920],
            [1078, 861],
            [1190, 791],
            [1331, 760],
            [1600, 590],
          ],
          22,
        )}
      />
      <path fill="url(#side)" d="M0 0H1600V900H0Z" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          stroke="#30485a"
          fill="none"
          strokeWidth="2.7"
          transform={
            "translate(" +
            (761 + rand() * 148) +
            " " +
            (182 + rand() * 94) +
            ") scale(" +
            (0.55 + rand() * 0.6) +
            ")"
          }
          d="M0 0Q11 -3 17 5Q21 -3 33 -5"
        />
      ))}
    </svg>
  );
}
export const Island = React.memo(art);
