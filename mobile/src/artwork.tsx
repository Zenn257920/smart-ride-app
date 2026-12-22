import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

// The same vehicle appears in the Yangon skyline and in driver offers.
function Car({ gold = false }: { gold?: boolean }) {
  const paint = gold ? "#ffb843" : "#10bd87",
    shade = gold ? "#ca6c21" : "#008961";
  return (
    <G>
      <Ellipse cx={84} cy={70} rx={81} ry={6} fill="#103632" opacity={0.16} />
      <Path
        d="M5 58L7 34Q7 30 13 29L27 25 46 11Q52 6 66 6H91Q103 6 113 14L130 28 153 33Q162 35 164 44L167 56Q167 60 162 61L142 63H16Q5 62 5 58Z"
        fill={paint}
      />
      <Path
        d="M7 37L126 32L154 35 164 42 162 46 126 41 41 43 7 47Z"
        fill="white"
        opacity={0.26}
      />
      <Path
        d="M6 51L44 52 111 48 163 52 167 58Q165 63 141 64H16Q5 63 5 58Z"
        fill={shade}
      />
      <Path
        d="M34 28L49 15Q54 10 64 10H91Q102 10 110 17L124 29Z"
        fill="#103d40"
      />
      <Path
        d="M41 26L53 16Q57 13 65 13H74L72 26ZM80 13H92Q100 13 106 18L117 27H80Z"
        fill="#438289"
      />
      <Path
        d="M48 26L63 13H70L56 26ZM85 26L98 14 104 17 94 26Z"
        fill="#9ddad4"
        opacity={0.75}
      />
      <Path
        d="M78 31V53M113 32L115 48M38 31L40 42"
        stroke={shade}
        strokeWidth={1.5}
      />
      <Path d="M6 58H165L164 62H8Z" fill="#103d40" />
      <Path d="M7 36H20L16 43H6Z" fill="#ff6248" />
      <Path d="M140 38L161 39 164 46 148 45Z" fill="#fffce6" />
      <Path d="M149 51H165L166 56H152Z" fill="#133638" />
      <Path
        d="M59 35H66M85 35H92"
        stroke="#174646"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      <Rect x={108} y={25} width={12} height={7} rx={3} fill={shade} />
      {[34, 131].map((x) => (
        <G key={x}>
          <Circle cx={x} cy={58} r={15} fill="#122e33" />
          <Circle cx={x} cy={58} r={9} fill="#d7e9e5" />
          <Circle cx={x} cy={58} r={5} fill="#668587" />
          <Circle cx={x} cy={58} r={2.3} fill="white" />
        </G>
      ))}
    </G>
  );
}

export function Vehicle({
  group = false,
  width = 68,
}: {
  group?: boolean;
  width?: number;
}) {
  return (
    <Svg width={width} height={Math.round(width * 0.47)} viewBox="0 0 172 80">
      <Car gold={group} />
    </Svg>
  );
}

function Pagoda() {
  return (
    <G>
      <Path
        fill="#efab41"
        d="M0 0L4 27 9 44Q10 58 23 68L24 74 35 79V87H-35V79L-24 74 -23 68Q-10 58 -9 44L-4 27Z"
      />
      <Path fill="#ffd76c" d="M0 1V80H-34L-23 73V68Q-10 58 -9 44L-4 27Z" />
      <Path
        d="M-5 29H5M-8 37H8M-10 44H10M-17 62H17M-25 70H25M-33 78H33"
        stroke="#d88627"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <Circle cy={2} r={2} fill="#ce7c1c" />
    </G>
  );
}

export function CityRide({ height = 190 }: { height?: number }) {
  return (
    <Svg
      width="100%"
      height={height}
      viewBox="0 0 390 190"
      preserveAspectRatio="xMidYMax meet"
    >
      <Circle cx={275} cy={71} r={49} fill="#ffda78" />
      <Path
        d="M8 58Q12 48 29 49Q37 27 54 39Q60 43 62 50Q80 47 85 58ZM169 38Q175 27 185 29Q196 5 215 23Q217 26 218 29Q235 28 241 38Z"
        fill="white"
        opacity={0.92}
      />
      <Path
        d="M0 118V84H20V64H40V93H61V73H82V107H103V54H128V100H152V75H181V99H197V65H222V91H242V120H304V83H328V63H356V98H367V80H390V139H0Z"
        fill="#abdcd0"
      />
      <Path
        d="M0 126V101H35V83H52V99H94V115H139V89H169V115H200V99H222V128H335V93H356V119H366V102H390V145H0Z"
        fill="#73c4af"
      />
      <G transform="translate(269 23) scale(1.25)">
        <Pagoda />
      </G>
      <G transform="translate(228 68) scale(.72)">
        <Pagoda />
      </G>
      <G transform="translate(314 76) scale(.62)">
        <Pagoda />
      </G>
      <Path
        d="M0 131Q12 105 27 118Q36 91 61 109Q75 98 90 118Q111 99 126 124Q182 107 209 122Q248 111 275 120Q294 111 311 119Q322 94 347 105Q362 84 390 99V153H0Z"
        fill="#219c77"
      />
      <Path
        d="M0 136Q35 137 46 124Q64 114 87 131Q142 119 205 134Q289 119 329 133Q350 103 390 115V190H0Z"
        fill="#087261"
      />
      <Path d="M0 159Q65 134 135 134L390 134V190H0Z" fill="#bddbd3" />
      <Path d="M0 175Q82 142 150 142H390V179H0Z" fill="#729995" />
      <Path
        d="M20 175L55 164 M302 157H339M356 157H390"
        stroke="#f9f6e6"
        strokeWidth={4}
      />
      <G transform="translate(68 43)">
        <Path
          d="M0 53C-9 40 -24 27 -24 12A24 24 0 0 1 24 12C24 27 9 40 0 53Z"
          fill="#075448"
        />
        <Circle cy={12} r={10} fill="#effff6" />
      </G>
      <G transform="translate(97 75) scale(1.25)">
        <Car />
      </G>
    </Svg>
  );
}
