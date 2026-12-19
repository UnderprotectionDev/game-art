/* eslint-disable */
// Snake 404 — Originkit

// Delivered by Originkit · stack: nextjs
"use client";

const RenderTarget = {
  current: () => "preview",
  hasRestrictions: () => false,
  canvas: "canvas",
  export: "export",
  preview: "preview",
  thumbnail: "thumbnail",
};

"use client"
import { AnimatePresence, motion } from "motion/react"
import type { Transition } from "motion/react"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react"

/*
 * Snake404 — a "page not found" screen built from rounded tiles that turns
 * into a game of Snake.
 *
 * - Intro: the code ("404") sweeps in as grey 3×5 tile glyphs, column by
 *   column, each tile popping from 40 % size, on a black ground.
 * - Space, an arrow key or a tap starts a round: the border wall traces
 *   itself round the frame from the bottom gap,
 *   the obstacle pieces draw in one tile after another, and a three-tile
 *   snake starts at the lower left heading right with the first apple at the
 *   far right. The 404 itself stays put and is solid.
 * - Each apple grows the snake by one. The gaps in the wall lead out to the
 *   opposite side. Hitting a wall, an obstacle, the code or itself stops the
 *   snake and turns its head red; a beat later a frosted veil (backdrop blur
 *   over a dim of the ground) settles over the frame with "Tap to play again"
 *   in its centre. A tap anywhere, or Space, starts the next round.
 *
 * Board, glyphs, snake and apple are drawn on one Canvas2D: a few hundred
 * rounded rects, batched by colour, redrawn only when something changes (a
 * step of the snake, a tile popping in, a prop). At rest it draws nothing.
 * The text and buttons are DOM, played by framer-motion.
 */

// ---------------------------------------------------------------- reference

// The reference frame: a 38 × 22 board of 40 px cells.
const CELL = 40
const BASE_COLS = 38
const BASE_ROWS = 22
const REF_W = BASE_COLS * CELL // 1520
const REF_H = BASE_ROWS * CELL // 880
const REF_ASPECT = REF_W / REF_H

// The board's layout, in the reference's own cell coordinates.
const GAP_COLS = [17, 18] // the two cells left open in the top and bottom walls
const GAP_ROWS = [4, 5] // and in the left and right walls
const TRACE_FROM_COL = 16 // the border traces itself from here, along the bottom, round to the far side of the gap
const CODE_ROW = 8 // the top row of the glyphs
const CODE_CENTRE = 18 // the column the glyphs centre on ("404" spans 13–23)
const MAX_CHARS = 8
const SPAWN = [
    [4, 15],
    [3, 15],
    [2, 15],
] // head first, heading right
const FIRST_APPLE = [35, 8]

/** An obstacle piece: its cells in the order they draw in, and when it starts (ms after the board appears). */
interface Piece {
    cells: number[][]
    start: number
}
// Measured from the reference: each piece starts on its own beat and draws a
// tile at a time.
const PIECES: Piece[] = [
    { cells: [[14, 2], [15, 2], [16, 2]], start: 117 },
    { cells: [[8, 4], [8, 5], [8, 6], [8, 7]], start: 117 },
    { cells: [[33, 18], [32, 18]], start: 117 },
    { cells: [[24, 5], [25, 5], [26, 5], [27, 5], [28, 5]], start: 150 },
    { cells: [[4, 18], [4, 19]], start: 183 },
    { cells: [[35, 16], [35, 17], [35, 18], [35, 19]], start: 233 },
    { cells: [[3, 4], [4, 4]], start: 267 },
    { cells: [[14, 16], [15, 16], [16, 16], [17, 16]], start: 333 },
    { cells: [[20, 17], [21, 17]], start: 333 },
]
const PIECE_STEP = 38 // ms between tiles of one piece

// Timing of the code's sweep and the round's start (measured).
const ROW_STAGGER = 6 // ms between rows of one glyph column
const SNAKE_FADE = 100 // ms for the snake to darken in
const APPLE_POP = 110 // ms for an apple to pop in
const APPLE_FROM = 0.45 // and the size it pops from
const DEMO_HOLD = 450 // ms a crashed demo snake lies still
const DEMO_FADE = 300 // then fades out before it respawns

// Text and buttons, in px at the reference frame.
const UI_BLUR = 4 // px of blur the veil's text comes in from
const UI_RISE = 4 // px it rises as it comes in
const TEXT_LAG = 0.08 // s the text follows the veil by
const PERSPECTIVE = 2000 // px at the reference frame: the lens Tilt leans the board under
const SWIPE = 18 // px of drag that counts as a swipe
const MAX_PIXELS = 4.2e6 // drawing-buffer budget

const WEB_FONT = "Inter"

// 3 × 5 tile glyphs, rows top to bottom.
const GLYPHS: Record<string, string> = {
    "0": "111101101101111",
    "1": "010110010010111",
    "2": "111001111100111",
    "3": "111001111001111",
    "4": "101101111001001",
    "5": "111100111001111",
    "6": "111100111101111",
    "7": "111001001001001",
    "8": "111101111101111",
    "9": "111101111001111",
    A: "111101111101101",
    B: "110101110101110",
    C: "111100100100111",
    D: "110101101101110",
    E: "111100111100111",
    F: "111100111100100",
    G: "111100101101111",
    H: "101101111101101",
    I: "111010010010111",
    J: "001001001101111",
    K: "101101110101101",
    L: "100100100100111",
    M: "101111111101101",
    N: "110101101101101",
    O: "111101101101111",
    P: "111101111100100",
    Q: "111101101111011",
    R: "111101110101101",
    S: "111100111001111",
    T: "111010010010010",
    U: "101101101101111",
    V: "101101101101010",
    W: "101101111111101",
    X: "101101010101101",
    Y: "101101010010010",
    Z: "111001010100111",
    "?": "111001011000010",
    "!": "010010010000010",
    "-": "000000111000000",
    ".": "000000000000010",
    " ": "000000000000000",
}

// ---------------------------------------------------------------- types

interface FontValue {
    fontFamily?: string
    fontWeight?: string | number
    fontStyle?: string
    fontSize?: string | number
    letterSpacing?: string | number
    lineHeight?: string | number
}

export interface Snake404Content {
    /** The tiles drawn big in the middle: digits, letters, ? ! - . (up to 8). */
    code: string
    /** Centred on the veil after a round; a tap anywhere (or Space) starts the next. */
    again: string
}

export interface Snake404Board {
    /** The scattered wall pieces inside the board. */
    obstacles: boolean
    /** The code's tiles stop the snake like any wall. */
    solidCode: boolean
    /** Openings in the wall that lead out to the opposite side. */
    gaps: boolean
}

export interface Snake404Tiles {
    wall: string
    code: string
    snake: string
    head: string
    apple: string
}

export interface Snake404Placement {
    x: number
    y: number
    angle: number
    tilt: number
}

export interface Snake404Entrance {
    animate: boolean
    /** s before the code starts sweeping in. */
    delay: number
    /** ms between glyph columns. */
    stagger: number
}

export interface Snake404Play {
    /** Step jumps a cell per move, as in the reference; Glide slides between cells. */
    movement: "step" | "glide"
    /** The snake plays itself behind the intro until someone starts a round. */
    demo: boolean
    /** Page: the keys work while the board is on screen. Focus: only after clicking into it. */
    keys: "page" | "focus" | "off"
}

export interface Snake404Advanced {
    gap: number
    apple: number
    popFrom: number
    popTime: number
    trace: number
    grow: number
    veilBlur: number
    veilDim: number
    veilDelay: number
}

export interface Snake404Props {
    content?: Partial<Snake404Content>
    background?: string
    font?: FontValue
    textColor?: string
    board?: Partial<Snake404Board>
    /** 30–100 %: how big the tiles draw. Below 100 the board grows more cells around the reference layout. */
    scale?: number
    /** px at the reference 40 px cell: the tiles' corners. */
    radius?: number
    tiles?: Partial<Snake404Tiles>
    placement?: Partial<Snake404Placement>
    entrance?: Partial<Snake404Entrance>
    play?: Partial<Snake404Play>
    /** 0–10: how fast the snake moves (5 = 9 cells a second). */
    speed?: number
    /** Plays the veil and its text fading in and out. The tiles keep their own pop. */
    transition?: Transition
    advanced?: Partial<Snake404Advanced>
    style?: CSSProperties
}

// ---------------------------------------------------------------- defaults

const DEFAULT_CONTENT: Snake404Content = {
    code: "404",
    again: "Tap to play again",
}
const DEFAULT_BACKGROUND = "#000000"
const DEFAULT_FONT: FontValue = {
    fontFamily: WEB_FONT,
    fontWeight: 500,
    fontStyle: "normal",
    fontSize: 20,
    letterSpacing: "-0.01em",
    lineHeight: "1.4em",
}
const DEFAULT_TEXT_COLOR = "#F4F4F6"
const DEFAULT_BOARD: Snake404Board = { obstacles: true, solidCode: true, gaps: true }
const DEFAULT_SCALE = 100
const DEFAULT_RADIUS = 6
// Dark theme: the reference's light board mirrored onto black, each tile about as
// far from the ground as it was there (walls faint, code brighter, snake near white).
const DEFAULT_TILES: Snake404Tiles = { wall: "#2C2B2F", code: "#57565C", snake: "#C9C8CD", head: "#F4F4F6", apple: "#F0153A" }
const DEFAULT_PLACEMENT: Snake404Placement = { x: 0, y: 0, angle: 0, tilt: 0 }
const DEFAULT_ENTRANCE: Snake404Entrance = { animate: true, delay: 0.1, stagger: 38 }
const DEFAULT_PLAY: Snake404Play = { movement: "step", demo: false, keys: "page" }
const DEFAULT_SPEED = 5
const DEFAULT_TRANSITION: Transition = { type: "tween", duration: 0.2, ease: [0.25, 1, 0.5, 1] }
const DEFAULT_ADVANCED: Snake404Advanced = {
    gap: 16.5,
    apple: 73,
    popFrom: 40,
    popTime: 200,
    trace: 380,
    grow: 1,
    veilBlur: 12,
    veilDim: 45,
    veilDelay: 0.35,
}

// ---------------------------------------------------------------- helpers

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const num = (v: unknown, fallback: number) => (typeof v === "number" && isFinite(v) ? v : fallback)
const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4)

/** Framer sends sizes as numbers or CSS strings; em, % and bare line heights are relative to the size. */
function fontLen(v: unknown, size: number, fallback: number, bareIsEm: boolean): number {
    if (typeof v === "number" && isFinite(v)) return bareIsEm ? v * size : v
    if (typeof v !== "string" || !v.trim()) return fallback
    const n = parseFloat(v)
    if (!isFinite(n)) return fallback
    if (/r?em\s*$/i.test(v)) return n * size
    if (/%\s*$/.test(v)) return (n / 100) * size
    if (/px\s*$/i.test(v)) return n
    return bareIsEm ? n * size : n
}
function weightOf(f: FontValue) {
    const w = Number(f.fontWeight)
    return isFinite(w) && w > 0 ? clamp(w, 100, 900) : 500
}
function familyOf(f: FontValue) {
    const fam = String(f.fontFamily || "").trim()
    if (!fam) return `"${WEB_FONT}", system-ui, -apple-system, sans-serif`
    return /[,"']/.test(fam) ? fam : `"${fam}", system-ui, -apple-system, sans-serif`
}

const requested = new Set<string>()
/** Asks Google Fonts for the family in the weights the text uses (label and count), with the italic axis when needed. */
function ensureFont(doc: Document, f: FontValue) {
    const fam = String(f.fontFamily || "").trim()
    if (!fam || /[,"']/.test(fam) || /^(serif|sans-serif|monospace|system-ui)$/i.test(fam)) return
    const w = Math.round(weightOf(f) / 100) * 100
    const ws = Array.from(new Set([clamp(w - 100, 100, 900), w, clamp(w + 100, 100, 900)])).sort((a, b) => a - b)
    const italic = f.fontStyle === "italic" ? 1 : 0
    const key = `${fam}|${ws.join(".")}|${italic}`
    const id = `s404-font-${key.replace(/[^a-zA-Z0-9]/g, "-")}`
    if (requested.has(id) || doc.getElementById(id)) return
    requested.add(id)
    const link = doc.createElement("link")
    link.id = id
    link.rel = "stylesheet"
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fam).replace(/%20/g, "+")}:ital,wght@${ws
        .map((x) => `${italic},${x}`)
        .join(";")}&display=swap`
    doc.head.appendChild(link)
}

/** The board's grid for a frame: the reference layout contained, with more cells around it where the frame (or a Scale below 100) leaves room. */
interface Layout {
    W: number
    H: number
    cols: number
    rows: number
    /** Cell pitch across and down (they differ by a hair, as in the reference, so the board meets every edge). */
    px: number
    py: number
    /** Where the reference's 38 × 22 block sits in the grid. */
    offX: number
    offY: number
    /** px per reference px. */
    u: number
}
function layoutFor(W: number, H: number, scalePct: number): Layout {
    // Contain: S = min(H, W / aspect). In a frame as wide as the reference or
    // wider it is the height; in a taller one the whole board shrinks to fit.
    const S = Math.min(H, W / REF_ASPECT)
    const sc = clamp(scalePct, 10, 100) / 100
    const u = (S / REF_H) * sc
    const target = Math.max(1, CELL * u)
    const cols = Math.max(BASE_COLS, Math.round(W / target))
    const rows = Math.max(BASE_ROWS, Math.round(H / target))
    return { W, H, cols, rows, px: W / cols, py: H / rows, offX: Math.floor((cols - BASE_COLS) / 2), offY: Math.floor((rows - BASE_ROWS) / 2), u }
}

/** The code as glyph cells, in reference coordinates, with each tile's column in the sweep. */
function codeCells(text: string): { cells: number[][]; cols: number[] } {
    const chars = Array.from(String(text || "").toUpperCase())
        .map((c) => (GLYPHS[c] ? c : " "))
        .slice(0, MAX_CHARS)
    const cells: number[][] = []
    const cols: number[] = []
    if (!chars.length) return { cells, cols }
    const width = chars.length * 4 - 1
    const left = CODE_CENTRE - Math.floor((width - 1) / 2)
    chars.forEach((c, n) => {
        const g = GLYPHS[c]
        for (let r = 0; r < 5; r++)
            for (let q = 0; q < 3; q++) {
                if (g[r * 3 + q] !== "1") continue
                cells.push([left + n * 4 + q, CODE_ROW + r])
                cols.push(n * 4 + q)
            }
    })
    return { cells, cols }
}

const KIND_WALL = 1
const KIND_CODE = 2

/** Every tile on the board: where it is, what it is, and its pop delay (ms after the intro for code, after the start for walls). */
interface Board {
    key: string
    cols: number
    rows: number
    /** Per cell: 0 open, 1 wall, 2 code (solid or not). */
    solid: Uint8Array
    cell: Int32Array
    kind: Uint8Array
    delay: Float32Array
    /** The last tile's delay per kind, for knowing when an entrance has finished. */
    lastWall: number
    lastCode: number
}

function buildBoard(L: Layout, codeText: string, board: Snake404Board, stagger: number, trace: number): Board {
    const { cols, rows, offX, offY } = L
    const key = [cols, rows, offX, offY, codeText, board.obstacles, board.solidCode, board.gaps, stagger, trace].join("|")
    const solid = new Uint8Array(cols * rows)
    const cellL: number[] = []
    const kindL: number[] = []
    const delayL: number[] = []
    const reserved = new Set<number>()
    const idx = (i: number, j: number) => j * cols + i
    for (const [i, j] of SPAWN) reserved.add(idx(i + offX, j + offY))
    reserved.add(idx(SPAWN[0][0] + 1 + offX, SPAWN[0][1] + offY))

    // Code glyphs.
    const code = codeCells(codeText)
    let lastCode = 0
    code.cells.forEach(([ci, cj], n) => {
        const i = ci + offX
        const j = cj + offY
        if (i <= 0 || j <= 0 || i >= cols - 1 || j >= rows - 1) return
        const c = idx(i, j)
        solid[c] = KIND_CODE
        const d = code.cols[n] * stagger + (cj - CODE_ROW) * ROW_STAGGER
        lastCode = Math.max(lastCode, d)
        cellL.push(c)
        kindL.push(KIND_CODE)
        delayL.push(d)
    })

    // Border, traced from the bottom gap, along the bottom to the left, up,
    // across the top, down the right and back along the bottom.
    const path: number[][] = []
    const startCol = clamp(TRACE_FROM_COL + offX, 0, cols - 1)
    for (let i = startCol; i >= 0; i--) path.push([i, rows - 1])
    for (let j = rows - 2; j >= 0; j--) path.push([0, j])
    for (let i = 1; i < cols; i++) path.push([i, 0])
    for (let j = 1; j < rows; j++) path.push([cols - 1, j])
    for (let i = cols - 2; i > startCol; i--) path.push([i, rows - 1])
    const gapCols = new Set(GAP_COLS.map((c) => c + offX))
    const gapRows = new Set(GAP_ROWS.map((r) => r + offY))
    let lastWall = 0
    path.forEach(([i, j], p) => {
        const isGap = board.gaps && (((j === 0 || j === rows - 1) && gapCols.has(i)) || ((i === 0 || i === cols - 1) && gapRows.has(j)))
        if (isGap) return
        const c = idx(i, j)
        solid[c] = KIND_WALL
        const d = (p / path.length) * trace
        lastWall = Math.max(lastWall, d)
        cellL.push(c)
        kindL.push(KIND_WALL)
        delayL.push(d)
    })

    // Obstacle pieces.
    if (board.obstacles) {
        for (const piece of PIECES) {
            piece.cells.forEach(([pi, pj], n) => {
                const i = pi + offX
                const j = pj + offY
                if (i <= 0 || j <= 0 || i >= cols - 1 || j >= rows - 1) return
                const c = idx(i, j)
                if (solid[c] || reserved.has(c)) return
                solid[c] = KIND_WALL
                const d = piece.start + n * PIECE_STEP
                lastWall = Math.max(lastWall, d)
                cellL.push(c)
                kindL.push(KIND_WALL)
                delayL.push(d)
            })
        }
    }
    return {
        key,
        cols,
        rows,
        solid,
        cell: Int32Array.from(cellL),
        kind: Uint8Array.from(kindL),
        delay: Float32Array.from(delayL),
        lastWall,
        lastCode,
    }
}

/** A rounded rect as a sub-path (arcTo works everywhere roundRect does not). */
function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2))
    ctx.moveTo(x + rr, y)
    ctx.arcTo(x + w, y, x + w, y + h, rr)
    ctx.arcTo(x + w, y + h, x, y + h, rr)
    ctx.arcTo(x, y + h, x, y, rr)
    ctx.arcTo(x, y, x + w, y, rr)
    ctx.closePath()
}

const DX = [0, 1, 0, -1]
const DY = [-1, 0, 1, 0]

type Phase = "intro" | "play" | "over"

/** Everything the engine reads each frame, merged at render. */
interface EngineConfig {
    layout: Layout | null
    shown: number
    codeText: string
    board: Snake404Board
    tiles: Snake404Tiles
    radius: number
    entrance: Snake404Entrance
    play: Snake404Play
    interval: number
    adv: Snake404Advanced
    reduced: boolean
    onCanvas: boolean
}

// ---------------------------------------------------------------- icons

// ---------------------------------------------------------------- component

/**
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any
 * @framerIntrinsicWidth 1520
 * @framerIntrinsicHeight 880
 */
function __OriginkitBase_Snake404({
    content,
    background = "#000000",
    font,
    textColor = "#F4F5F6",
    board,
    scale = 100,
    radius = 6,
    tiles,
    placement,
    entrance,
    play,
    speed = 5,
    transition = {"ease":[0.25,1,0.5,1],"mass":1,"type":"tween","damping":60,"duration":0.2,"stiffness":800},
    advanced,
    style,
}: Snake404Props) {
    const ct = { ...DEFAULT_CONTENT, ...content }
    const f = { ...DEFAULT_FONT, ...font }
    const bd = { ...DEFAULT_BOARD, ...board }
    const tl = { ...DEFAULT_TILES, ...tiles }
    const pl = { ...DEFAULT_PLACEMENT, ...placement }
    const en = { ...DEFAULT_ENTRANCE, ...entrance }
    const pg = { ...DEFAULT_PLAY, ...play }
    const adv = { ...DEFAULT_ADVANCED, ...advanced }

    const rootRef = useRef<HTMLDivElement>(null)
    const stageRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)

    const [size, setSize] = useState<{ w: number; h: number; shown: number } | null>(null)
    const [phase, setPhase] = useState<Phase>("intro")
    const [reduced, setReduced] = useState(false)
    const [onCanvas, setOnCanvas] = useState(false)

    const L = useMemo(() => (size ? layoutFor(size.w, size.h, num(scale, DEFAULT_SCALE)) : null), [size, scale])

    // Speed 0–10 → ms per step: 5 is the reference's 110 ms; each 5 halves or doubles it.
    const interval = 110 * Math.pow(2, (5 - clamp(num(speed, DEFAULT_SPEED), 0, 10)) / 5)

    const cfg: EngineConfig = {
        layout: L,
        shown: size?.shown ?? 1,
        codeText: String(ct.code ?? ""),
        board: bd,
        tiles: tl,
        radius: num(radius, DEFAULT_RADIUS),
        entrance: en,
        play: pg,
        interval,
        adv,
        reduced,
        onCanvas,
    }
    const cfgRef = useRef(cfg)
    cfgRef.current = cfg

    /** The engine's public face: set once in the effect below. */
    const api = useRef<{ start: () => void; retry: () => void; turn: (d: number) => void; wake: () => void; phase: () => Phase } | null>(null)

    // Environment flags, client only.
    useEffect(() => {
        const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)")
        setReduced(!!mq?.matches)
        setOnCanvas(RenderTarget.current() === RenderTarget.canvas)
        const onMq = () => setReduced(!!mq?.matches)
        mq?.addEventListener?.("change", onMq)
        return () => mq?.removeEventListener?.("change", onMq)
    }, [])

    // Fonts for the DOM text.
    useEffect(() => {
        const doc = rootRef.current?.ownerDocument
        if (doc) ensureFont(doc, f)
    }, [f.fontFamily, f.fontWeight, f.fontStyle])

    // Frame size from a ResizeObserver; the shown scale is read once per resize.
    useIsoLayoutEffect(() => {
        const el = rootRef.current
        if (!el) return
        const measure = (w: number, h: number) => {
            if (!(w > 0 && h > 0)) return
            const r = el.getBoundingClientRect()
            const shown = clamp(r.width / w || 1, 1, 2)
            setSize((s) => (s && Math.abs(s.w - w) < 0.5 && Math.abs(s.h - h) < 0.5 && Math.abs(s.shown - shown) / s.shown < 0.05 ? s : { w, h, shown }))
        }
        measure(el.offsetWidth, el.offsetHeight)
        const ro = new ResizeObserver((entries) => {
            const e = entries[entries.length - 1]
            measure(e.contentRect.width, e.contentRect.height)
        })
        ro.observe(el)
        return () => ro.disconnect()
    }, [])

    // ------------------------------------------------------------ engine
    useEffect(() => {
        const canvas = canvasRef.current
        const root = rootRef.current
        if (!canvas || !root) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return

        let raf = 0
        let last = 0
        let due = 0
        let clock = 0 // ms, advances only while the loop runs
        let visible = true
        let dirty = true
        let busyUntil = 0

        let bdata: Board | null = null
        let introAt = Infinity // clock time the code starts sweeping in
        let revealAt = Infinity // and the walls
        let introPending = true

        let ph: Phase = "intro"
        let demoOn = false
        let body: number[] = []
        let prev: number[] = []
        let occ = new Uint16Array(0)
        let dir = 1
        const queue: number[] = []
        let grow = 0
        let apple = -1
        let appleAt = 0
        let eaten = -1 // the apple just eaten, kept on screen while a gliding head slides onto it
        let snakeAt = Infinity
        let dead = false
        let deadAt = 0
        let tickAcc = 0
        let cw = 0
        let chh = 0

        const cfgNow = () => cfgRef.current
        const instant = () => {
            const c = cfgNow()
            return c.reduced || c.onCanvas || !c.entrance.animate
        }
        const popTime = () => (cfgNow().reduced ? 0 : Math.max(0, cfgNow().adv.popTime))
        const busy = (until: number) => {
            busyUntil = Math.max(busyUntil, until)
        }

        // --- board -----------------------------------------------------
        const rebuild = () => {
            const c = cfgNow()
            const L = c.layout
            if (!L) return
            const key = [L.cols, L.rows, L.offX, L.offY, c.codeText, c.board.obstacles, c.board.solidCode, c.board.gaps, c.entrance.stagger, c.adv.trace].join("|")
            if (bdata && bdata.key === key) return
            const sameGrid = bdata && bdata.cols === L.cols && bdata.rows === L.rows
            bdata = buildBoard(L, c.codeText, c.board, Math.max(0, num(c.entrance.stagger, 38)), Math.max(0, num(c.adv.trace, 380)))
            occ = new Uint16Array(L.cols * L.rows)
            if (!sameGrid && (ph === "play" || body.length)) {
                // The grid itself changed under a round: start it over on the new grid.
                if (ph === "play") spawn(false)
                else if (demoOn) spawn(true)
                else body = []
            } else {
                for (const b of body) occ[b]++
                if (apple >= 0 && bdata.solid[apple]) placeApple(false)
            }
            dirty = true
        }

        const cellOf = (i: number, j: number) => {
            const c = cfgNow()
            const L = c.layout as Layout
            return (j + L.offY) * L.cols + (i + L.offX)
        }

        const placeApple = (first: boolean) => {
            if (!bdata) return
            const { cols, rows, solid } = bdata
            let pick = -1
            if (first) {
                const c = cellOf(FIRST_APPLE[0], FIRST_APPLE[1])
                if (c >= 0 && c < solid.length && !solid[c] && !occ[c]) pick = c
            }
            if (pick < 0) {
                const free: number[] = []
                for (let j = 1; j < rows - 1; j++)
                    for (let i = 1; i < cols - 1; i++) {
                        const c = j * cols + i
                        if (!solid[c] && !occ[c]) free.push(c)
                    }
                if (free.length) pick = free[Math.floor(Math.random() * free.length)]
            }
            apple = pick
            appleAt = clock
            busy(clock + APPLE_POP)
        }

        const spawn = (asDemo: boolean) => {
            if (!bdata) return
            occ.fill(0)
            body = SPAWN.map(([i, j]) => cellOf(i, j))
            prev = body.slice()
            for (const b of body) occ[b]++
            dir = 1
            queue.length = 0
            grow = 0
            eaten = -1
            dead = false
            tickAcc = 0
            demoOn = asDemo
            snakeAt = clock
            busy(clock + SNAKE_FADE)
            placeApple(true)
            dirty = true
        }

        const revealBoard = () => {
            if (revealAt !== Infinity) return
            revealAt = instant() ? -Infinity : clock
            if (bdata) busy(clock + bdata.lastWall + popTime())
        }

        const setPh = (p: Phase) => {
            ph = p
            setPhase(p)
        }

        const start = () => {
            if (!bdata || ph === "play") return
            if (introPending) beginIntro(true)
            revealBoard()
            spawn(false)
            setPh("play")
            wake()
        }

        // --- the game ---------------------------------------------------
        const nextCell = (from: number, d: number): number => {
            if (!bdata) return -1
            const { cols, rows } = bdata
            let i = (from % cols) + DX[d]
            let j = Math.floor(from / cols) + DY[d]
            // Out through a gap: in on the far side.
            if (i < 0) i = cols - 1
            else if (i >= cols) i = 0
            if (j < 0) j = rows - 1
            else if (j >= rows) j = 0
            return j * cols + i
        }
        const blocked = (c: number, tailFree: boolean): boolean => {
            if (!bdata) return true
            const s = bdata.solid[c]
            if (s === KIND_WALL) return true
            if (s === KIND_CODE && cfgNow().board.solidCode) return true
            if (occ[c]) {
                // The tail moves out of the way this step unless the snake is growing.
                if (tailFree && c === body[body.length - 1] && occ[c] === 1) return false
                return true
            }
            return false
        }

        /** Demo steering: the shortest path to the apple, or failing that the move with the most room. */
        const think = (): number => {
            if (!bdata) return dir
            const n = bdata.cols * bdata.rows
            const head = body[0]
            const from = new Int32Array(n).fill(-1)
            const firstDir = new Int8Array(n).fill(-1)
            const q = new Int32Array(n)
            let qh = 0
            let qt = 0
            from[head] = head
            for (let d = 0; d < 4; d++) {
                if (d === (dir + 2) % 4) continue
                const c = nextCell(head, d)
                if (c < 0 || from[c] >= 0 || blocked(c, grow === 0)) continue
                from[c] = head
                firstDir[c] = d
                q[qt++] = c
            }
            while (qh < qt) {
                const c = q[qh++]
                if (c === apple) return firstDir[c]
                for (let d = 0; d < 4; d++) {
                    const m = nextCell(c, d)
                    if (m < 0 || from[m] >= 0 || blocked(m, false)) continue
                    from[m] = c
                    firstDir[m] = firstDir[c]
                    q[qt++] = m
                }
            }
            // No path: take the move that leaves the most open cells.
            let best = dir
            let bestRoom = -1
            for (let d = 0; d < 4; d++) {
                if (d === (dir + 2) % 4) continue
                const c = nextCell(head, d)
                if (c < 0 || blocked(c, grow === 0)) continue
                const seen = new Uint8Array(n)
                let room = 0
                const st = [c]
                seen[c] = 1
                while (st.length && room < 400) {
                    const x = st.pop() as number
                    room++
                    for (let e = 0; e < 4; e++) {
                        const m = nextCell(x, e)
                        if (m >= 0 && !seen[m] && !blocked(m, false)) {
                            seen[m] = 1
                            st.push(m)
                        }
                    }
                }
                if (room > bestRoom) {
                    bestRoom = room
                    best = d
                }
            }
            return best
        }

        const tick = () => {
            if (!bdata || dead || !body.length) return
            if (demoOn) dir = think()
            else
                while (queue.length) {
                    const d = queue.shift() as number
                    if (d !== dir && d !== (dir + 2) % 4) {
                        dir = d
                        break
                    }
                }
            const head = body[0]
            const nx = nextCell(head, dir)
            prev = body.slice()
            if (nx < 0 || blocked(nx, grow === 0)) {
                dead = true
                deadAt = clock
                prev = body.slice()
                dirty = true
                if (demoOn) busy(clock + DEMO_HOLD + DEMO_FADE)
                else {
                    setPh("over")
                }
                return
            }
            body.unshift(nx)
            occ[nx]++
            eaten = -1
            if (nx === apple) {
                eaten = apple
                grow += Math.max(0, Math.round(num(cfgNow().adv.grow, 1)))
                apple = -1
            }
            if (grow > 0) grow--
            else {
                const t = body.pop() as number
                occ[t]--
            }
            if (apple < 0) placeApple(false)
            dirty = true
        }

        const turn = (d: number) => {
            if (ph !== "play" || dead) return
            const lastDir = queue.length ? queue[queue.length - 1] : dir
            if (d === lastDir || d === (lastDir + 2) % 4) return
            if (queue.length < 3) queue.push(d)
        }

        // --- intro -------------------------------------------------------
        const beginIntro = (now: boolean) => {
            if (!introPending) return
            introPending = false
            introAt = instant() || now ? -Infinity : clock + Math.max(0, num(cfgNow().entrance.delay, 0.1)) * 1000
            if (bdata && introAt !== -Infinity) busy(introAt + bdata.lastCode + popTime())
            dirty = true
        }

        // --- drawing -------------------------------------------------------
        const sizeCanvas = () => {
            const c = cfgNow()
            const L = c.layout
            if (!L) return false
            const dpr = Math.min(2, window.devicePixelRatio || 1) * c.shown
            const cap = Math.min(1, Math.sqrt(MAX_PIXELS / Math.max(1, L.W * L.H * dpr * dpr)))
            const w = Math.max(1, Math.round(L.W * dpr * cap))
            const h = Math.max(1, Math.round(L.H * dpr * cap))
            if (w !== cw || h !== chh) {
                cw = w
                chh = h
                canvas.width = w
                canvas.height = h
                dirty = true
            }
            return true
        }

        const draw = () => {
            const c = cfgNow()
            const L = c.layout
            if (!L || !bdata || !sizeCanvas()) return
            ctx.setTransform(1, 0, 0, 1, 0, 0)
            ctx.clearRect(0, 0, cw, chh)
            ctx.setTransform(cw / L.W, 0, 0, chh / L.H, 0, 0)
            const { px, py } = L
            const pitch = Math.min(px, py)
            const gap = clamp(num(c.adv.gap, 16.5), 0, 60) / 100 * pitch
            const tw = px - gap
            const th = py - gap
            const rad = clamp(c.radius, 0, 40) * (pitch / CELL)
            const pt = popTime()
            const from = clamp(num(c.adv.popFrom, 40), 0, 100) / 100
            const cols = bdata.cols

            // Tiles: settled ones batched per colour, popping ones one by one.
            const kinds = [KIND_WALL, KIND_CODE]
            for (const k of kinds) {
                const base = k === KIND_CODE ? introAt : revealAt
                if (base === Infinity) continue
                const colour = k === KIND_CODE ? c.tiles.code : c.tiles.wall
                ctx.fillStyle = colour
                ctx.globalAlpha = 1
                ctx.beginPath()
                let any = false
                for (let n = 0; n < bdata.cell.length; n++) {
                    if (bdata.kind[n] !== k) continue
                    const p = pt > 0 ? (clock - (base + bdata.delay[n])) / pt : 1
                    if (p < 1) continue
                    const cell = bdata.cell[n]
                    const i = cell % cols
                    const j = (cell - i) / cols
                    rrect(ctx, i * px + gap / 2, j * py + gap / 2, tw, th, rad)
                    any = true
                }
                if (any) ctx.fill()
                for (let n = 0; n < bdata.cell.length; n++) {
                    if (bdata.kind[n] !== k) continue
                    const p = pt > 0 ? (clock - (base + bdata.delay[n])) / pt : 1
                    if (p <= 0 || p >= 1) continue
                    const e = easeOutQuart(p)
                    const s = from + (1 - from) * e
                    const cell = bdata.cell[n]
                    const i = cell % cols
                    const j = (cell - i) / cols
                    const cx = (i + 0.5) * px
                    const cy = (j + 0.5) * py
                    ctx.globalAlpha = e
                    ctx.beginPath()
                    rrect(ctx, cx - (tw * s) / 2, cy - (th * s) / 2, tw * s, th * s, rad * s)
                    ctx.fill()
                }
            }
            ctx.globalAlpha = 1

            // Apples: the live one popping in, and in Glide the one being eaten until the head covers it.
            const glide = c.play.movement === "glide" && !c.reduced
            const t = glide && !dead ? clamp(tickAcc / c.interval, 0, 1) : 1
            const appleR = (clamp(num(c.adv.apple, 73), 10, 100) / 100) * pitch * 0.5
            ctx.fillStyle = c.tiles.apple
            if (glide && eaten >= 0 && t < 0.7 && body.length) {
                const i = eaten % cols
                const j = (eaten - i) / cols
                ctx.beginPath()
                ctx.arc((i + 0.5) * px, (j + 0.5) * py, appleR, 0, Math.PI * 2)
                ctx.fill()
            }
            if (apple >= 0 && body.length) {
                const p = c.reduced ? 1 : clamp((clock - appleAt) / APPLE_POP, 0, 1)
                const e = easeOutQuart(p)
                const s = APPLE_FROM + (1 - APPLE_FROM) * e
                const i = apple % cols
                const j = (apple - i) / cols
                ctx.globalAlpha = e
                ctx.beginPath()
                ctx.arc((i + 0.5) * px, (j + 0.5) * py, appleR * s, 0, Math.PI * 2)
                ctx.fill()
                ctx.globalAlpha = 1
            }

            // Snake.
            if (body.length) {
                let a = c.reduced ? 1 : clamp((clock - snakeAt) / SNAKE_FADE, 0, 1)
                if (dead && demoOn) a *= 1 - clamp((clock - deadAt - DEMO_HOLD) / DEMO_FADE, 0, 1)
                if (a > 0) {
                    const slide = glide && !dead
                    ctx.globalAlpha = a
                    const seg = (k: number) => {
                        const to = body[k]
                        const fr = slide ? (prev[Math.min(k, prev.length - 1)] ?? to) : to
                        const ti = to % cols
                        const tj = (to - ti) / cols
                        const fi = fr % cols
                        const fj = (fr - fi) / cols
                        let di = ti - fi
                        let dj = tj - fj
                        if (Math.abs(di) > 1 || Math.abs(dj) > 1) {
                            // Through a gap: slide out of one side and in at the other.
                            di = -Math.sign(di)
                            dj = -Math.sign(dj)
                            rrect(ctx, (fi + di * t) * px + gap / 2, (fj + dj * t) * py + gap / 2, tw, th, rad)
                            rrect(ctx, (ti - di * (1 - t)) * px + gap / 2, (tj - dj * (1 - t)) * py + gap / 2, tw, th, rad)
                            return
                        }
                        rrect(ctx, (fi + di * t) * px + gap / 2, (fj + dj * t) * py + gap / 2, tw, th, rad)
                    }
                    ctx.fillStyle = c.tiles.snake
                    ctx.beginPath()
                    for (let k = body.length - 1; k >= 1; k--) seg(k)
                    ctx.fill()
                    ctx.fillStyle = dead ? c.tiles.apple : c.tiles.head
                    ctx.beginPath()
                    seg(0)
                    ctx.fill()
                    ctx.globalAlpha = 1
                }
            }
        }

        // --- loop ------------------------------------------------------------
        const running = () => {
            const c = cfgNow()
            const moving = (ph === "play" && !dead) || (demoOn && body.length > 0 && ph === "intro")
            return moving || clock < busyUntil || dirty || (introPending && !!c.layout)
        }

        const frame = (now: number) => {
            raf = 0
            if (!visible) {
                last = 0
                return
            }
            const dt = last ? Math.min(50, now - last) : 1000 / 60
            last = now
            clock += dt
            const c = cfgNow()
            if (!bdata) rebuild()
            if (!bdata) {
                last = 0
                return
            }
            if (introPending) beginIntro(false)

            // Demo: start it, stop it, respawn a crashed snake.
            if (ph === "intro") {
                const want = c.play.demo
                if (want && !demoOn) {
                    revealBoard()
                    spawn(true)
                } else if (!want && demoOn) {
                    demoOn = false
                    body = []
                    occ.fill(0)
                    apple = -1
                            dirty = true
                }
                if (demoOn && dead && clock - deadAt > DEMO_HOLD + DEMO_FADE) spawn(true)
            }

            // Steps on a fixed beat, whatever the refresh rate.
            const live = !dead && body.length > 0 && (ph === "play" || (demoOn && ph === "intro"))
            if (live) {
                tickAcc += dt
                let n = 0
                while (tickAcc >= c.interval && n < 4) {
                    tickAcc -= c.interval
                    tick()
                    n++
                    if (dead) break
                }
                if (tickAcc > c.interval) tickAcc = 0
                if (c.play.movement === "glide") dirty = true
            }

            // Draw at up to 60 fps, only when something changed.
            const animating = clock < busyUntil + 20
            if ((dirty || animating) && now >= due - 3) {
                due = Math.max(due + 1000 / 60, now)
                dirty = false
                draw()
            }
            if (running()) raf = requestAnimationFrame(frame)
            else last = 0
        }

        const wake = () => {
            dirty = true
            if (!raf && visible) raf = requestAnimationFrame(frame)
        }

        api.current = {
            start,
            retry: () => {
                if (ph !== "over") return
                spawn(false)
                setPh("play")
                wake()
            },
            turn,
            wake: () => {
                rebuild()
                wake()
            },
            phase: () => ph,
        }

        const io = new IntersectionObserver(
            (entries) => {
                const e = entries[entries.length - 1]
                const was = visible
                visible = e.isIntersecting
                if (visible && !was) wake()
            },
            { threshold: 0 }
        )
        io.observe(root)
        const onVis = () => {
            if (document.visibilityState === "visible") {
                last = 0
                wake()
            }
        }
        document.addEventListener("visibilitychange", onVis)
        wake()
        return () => {
            if (raf) cancelAnimationFrame(raf)
            io.disconnect()
            document.removeEventListener("visibilitychange", onVis)
            api.current = null
        }
    }, [])

    // Every render: the engine reads the merged props, rebuilding the board only when its inputs changed.
    const sig = JSON.stringify([L, size?.shown, cfg.codeText, bd, tl, cfg.radius, en, pg, interval, adv, reduced, onCanvas])
    useEffect(() => {
        api.current?.wake()
    }, [sig])

    // ------------------------------------------------------------ input
    const keysOn = pg.keys !== "off" && !onCanvas
    useEffect(() => {
        if (!keysOn) return
        const root = rootRef.current
        if (!root) return
        let onScreen = false
        const io = new IntersectionObserver((es) => (onScreen = es[es.length - 1].intersectionRatio > 0.25), { threshold: [0, 0.25, 0.5] })
        io.observe(root)
        const onKey = (e: KeyboardEvent) => {
            const a = api.current
            if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
            const t = e.target as HTMLElement | null
            if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
            if (pg.keys === "focus" ? !root.contains(document.activeElement) : !onScreen) return
            // Let a focused button or link inside the board take its own Space / Enter.
            if (t && root.contains(t) && t.closest("a,button") && (e.key === " " || e.key === "Enter")) return
            const k = e.key
            const d = k === "ArrowUp" || k === "w" || k === "W" ? 0 : k === "ArrowRight" || k === "d" || k === "D" ? 1 : k === "ArrowDown" || k === "s" || k === "S" ? 2 : k === "ArrowLeft" || k === "a" || k === "A" ? 3 : -1
            const ph = a.phase()
            if (k === " " || k === "Spacebar" || k === "Enter") {
                if (ph === "play") {
                    if (k === " ") e.preventDefault()
                    return
                }
                e.preventDefault()
                if (ph === "over") a.retry()
                else a.start()
                return
            }
            if (d < 0) return
            if (ph === "play") {
                e.preventDefault()
                a.turn(d)
            } else if (k.startsWith("Arrow")) {
                e.preventDefault()
                if (ph === "over") a.retry()
                else a.start()
                a.turn(d)
            }
        }
        window.addEventListener("keydown", onKey)
        return () => {
            window.removeEventListener("keydown", onKey)
            io.disconnect()
        }
    }, [keysOn, pg.keys])

    // Taps start a round; swipes steer it.
    const swipe = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
    const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (onCanvas) return
        if ((e.target as HTMLElement).closest?.("a,button")) return
        swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
    }
    const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        const s = swipe.current
        const a = api.current
        if (!s || !a || s.id !== e.pointerId) return
        const dx = e.clientX - s.x
        const dy = e.clientY - s.y
        if (Math.hypot(dx, dy) < SWIPE) return
        s.moved = true
        s.x = e.clientX
        s.y = e.clientY
        if (a.phase() !== "play") return
        // Undo the Angle so a swipe means the same on a turned board.
        const th = (-num(pl.angle, 0) * Math.PI) / 180
        const rx = dx * Math.cos(th) - dy * Math.sin(th)
        const ry = dx * Math.sin(th) + dy * Math.cos(th)
        a.turn(Math.abs(rx) > Math.abs(ry) ? (rx > 0 ? 1 : 3) : ry > 0 ? 2 : 0)
    }
    const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
        const s = swipe.current
        swipe.current = null
        const a = api.current
        if (!s || !a || s.id !== e.pointerId || s.moved) return
        const ph = a.phase()
        if (ph === "intro") a.start()
        else if (ph === "over") a.retry()
    }

    // ------------------------------------------------------------ layout of the text
    const u = L?.u ?? 1
    const fs = fontLen(f.fontSize, 14, 14, false)
    const size1 = fs * u
    const lh = fontLen(f.lineHeight, fs, fs * 1.4, true) * u
    const ls = fontLen(f.letterSpacing, fs, 0, false) * u
    const w = weightOf(f)
    const family = familyOf(f)
    const fontStyle = f.fontStyle === "italic" ? "italic" : "normal"

    const showOver = phase === "over" && !!L
    const veilDelay = reduced ? 0 : clamp(num(adv.veilDelay, 0.35), 0, 3)
    const veilBlur = clamp(num(adv.veilBlur, 12), 0, 60) * u
    const veilDim = clamp(num(adv.veilDim, 45), 0, 100)
    const hidden = reduced ? { opacity: 0 } : { opacity: 0, filter: `blur(${UI_BLUR * u}px)`, y: UI_RISE * u }
    const shownState = reduced ? { opacity: 1 } : { opacity: 1, filter: "blur(0px)", y: 0 }

    const textStyle: CSSProperties = {
        fontFamily: family,
        fontStyle,
        fontSize: size1,
        fontWeight: w,
        letterSpacing: ls,
        lineHeight: `${lh}px`,
        color: textColor,
        textAlign: "center",
        maxWidth: "100%",
        // CSS adds the spacing after the last letter too; balance it so the line centres.
        paddingLeft: ls > 0 ? ls : 0,
        WebkitFontSmoothing: "antialiased",
        MozOsxFontSmoothing: "grayscale",
    }

    const tilt = clamp(num(pl.tilt, 0), -80, 80)
    const stageTransform = `translate(${num(pl.x, 0)}%, ${num(pl.y, 0)}%) perspective(${PERSPECTIVE * u}px) rotateX(${tilt}deg) rotate(${num(pl.angle, 0)}deg)`

    return (
        <div
            ref={rootRef}
            tabIndex={pg.keys === "focus" ? 0 : -1}
            role="application"
            aria-label={`${ct.code} – press Space or tap to play`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (swipe.current = null)}
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                aspectRatio: `${REF_W} / ${REF_H}`,
                overflow: "hidden",
                background,
                touchAction: phase === "play" ? "none" : "pan-y",
                userSelect: "none",
                WebkitUserSelect: "none",
                outline: "none",
                ...style,
            }}
        >
            <div ref={stageRef} style={{ position: "absolute", inset: 0, transform: stageTransform, transformOrigin: "50% 50%" }}>
                <canvas ref={canvasRef} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
            </div>
            {/* The veil covers the frame, not the stage, so it stays put under Placement. */}
            <AnimatePresence>
                {showOver && (
                    <motion.div
                        key="veil"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1, transition: { ...transition, delay: veilDelay } }}
                        exit={{ opacity: 0, transition }}
                        style={{
                            position: "absolute",
                            inset: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            boxSizing: "border-box",
                            padding: 24 * u,
                            cursor: "pointer",
                            background: `color-mix(in srgb, ${background} ${veilDim}%, transparent)`,
                            backdropFilter: veilBlur > 0 ? `blur(${veilBlur}px)` : undefined,
                            WebkitBackdropFilter: veilBlur > 0 ? `blur(${veilBlur}px)` : undefined,
                        }}
                    >
                        {ct.again.trim() && (
                            <motion.div
                                initial={hidden}
                                animate={{ ...shownState, transition: { ...transition, delay: veilDelay + TEXT_LAG } }}
                                exit={{ ...hidden, transition }}
                                style={textStyle}
                            >
                                {ct.again}
                            </motion.div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    )
}

// ---------------------------------------------------------------- controls

// Control order arranged in the builder.

const __originkitPresetProps = {
  "content": {
    "code": "404",
    "retry": "Retry"
  },
  "advanced": {
    "gap": 16.5,
    "grow": 1,
    "apple": 73,
    "trace": 380,
    "fadeTo": 19.7,
    "popFrom": 40,
    "popTime": 200,
    "fadeFrom": 15.6
  }
};

export default function Snake404(props: Record<string, unknown>) {
  return <__OriginkitBase_Snake404 {...({ ...__originkitPresetProps, ...props } as unknown as import("react").ComponentProps<typeof __OriginkitBase_Snake404>)} />;
}
