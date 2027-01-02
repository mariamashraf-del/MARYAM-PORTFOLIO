// The brand's lettering, drawn with one pen of constant width.
// Both spellings of the name begin and end with the same letter. Two Arabic meems (م), face to face, make the M.
const M = (x) => `<path pathLength="1" d="M${x} 210V50a40 40 0 0 1 80 0V90a45 45 0 0 0 90 0V50a40 40 0 0 1 80 0V210M${x} 50a40 40 0 0 0 80 0M${x + 170} 50a40 40 0 0 0 80 0"/>`
const A = (x) => `<path pathLength="1" d="M${x} 210V90a80 80 0 0 1 160 0V210M${x} 140h160"/>`

export const mark = `<svg class="mark" viewBox="-14 -4 278 214" aria-hidden="true">${M(0)}</svg>`

export const latin = `<svg class="word" viewBox="-10 0 1440 210" role="img" aria-label="MARYAM">${M(0)}${A(322)}
<path pathLength="1" d="M560 210V10h60a62 62 0 0 1 0 124h-60M620 134a62 62 0 0 1 62 62v14"/><path pathLength="1" d="M736 0v42a72 72 0 0 0 144 0V0M808 114v96"/>${A(936)}${M(1170)}</svg>`

// The long line between the letters is a kashida, the stretch Arabic calligraphy uses to fill a line.
export const arabic = `<svg class="word" viewBox="-10 0 1440 300" role="img" aria-label="مريم">
<path pathLength="1" d="M1345 160a75 75 0 1 1 75-75a75 75 0 0 1-75 75H1120c0 80-50 130-150 130"/>
<path pathLength="1" d="M990 20v80a60 60 0 0 1-60 60H150a75 75 0 1 1 75-75a75 75 0 0 1-75 75H80a80 80 0 0 0-80 80v60"/>
<path class="dots" d="M862 200h26v26h-26zM906 200h26v26h-26z"/></svg>`

// The same name in its natural width, for small places.
export const arabicShort = `<svg class="word" viewBox="-10 0 740 410" aria-hidden="true">
<path d="M635 160a75 75 0 1 1 75-75a75 75 0 0 1-75 75H480c0 80-50 130-150 130"/>
<path d="M360 20v80a60 60 0 0 1-60 60H150a75 75 0 1 1 75-75a75 75 0 0 1-75 75H80a80 80 0 0 0-80 80v170"/>
<path class="dots" d="M232 200h26v26h-26zM276 200h26v26h-26z"/></svg>`
