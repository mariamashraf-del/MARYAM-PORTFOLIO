import s from './StreetMap.module.css'

/** Hand-drawn sketch of an invented block. Swap for a real map when there is a real address. */
export default function StreetMap() {
  return (
    <svg className={s.map} viewBox="0 0 800 560" role="img" aria-labelledby="map-title">
      <title id="map-title">Sketch map: NOIR is on Cinema Lane, one block north of Lantern Street. The metro exit is on the corner of Lantern Street and Press Street, and the car park is on Garden Street.</title>
      <rect width="800" height="560" className={s.ground} />
      <g className={s.blocks}>
        <path d="M0 0h150v170H0zM190 0h230v170H190zM460 0h340v150L460 170zM0 206h150v148H0zM190 206h90v148h-90zM460 206l340-22v170H460zM0 410h150v150H0zM190 410h230v150H190zM460 410h340v150H460z" />
        <path className={s.garden} d="M600 430h180v115H600z" />
      </g>
      <path className={s.noir} d="M300 206h120v148H300z" />
      <text className={s.big} x="360" y="290" textAnchor="middle">NOIR</text>
      <path className={s.walk} d="M205 382H440V188H360" />
      <circle className={s.dot} cx="205" cy="382" r="9" />
      <g className={s.names}>
        <text x="24" y="195">Cinema Lane</text>
        <text x="560" y="388">Lantern Street</text>
        <text transform="translate(176 150) rotate(-90)">Press Street</text>
        <text transform="translate(446 140) rotate(-90)">Garden Street</text>
        <text x="200" y="440">Metro, exit 3</text>
        <text x="480" y="240">Car park</text>
        <text x="615" y="495">Public garden</text>
      </g>
    </svg>
  )
}
