import { pixels, field, noise, smooth, cap, W } from './pixels'
import { palette } from './landscape'
const { sin, cos, abs, round, PI } = Math
type Palette = (typeof palette)[number]
export function sky(ctx: CanvasRenderingContext2D, scenes: HTMLCanvasElement[]) {
  const { dot, line, oval, star, halo, poly, rect } = pixels(ctx)
  function velaris(x: number, time: number) {
    const arc = x / 32
    const wind = time / 4
    return 42 + 12 * sin(arc + wind) + 6 * cos(arc * 2 - wind)
  }
  function lumos(time: number) {
    const beat = time * 4
    return 0.8 + 0.2 * sin(beat)
  }
  function lightGondor(time: number) {
    const ember = sin(time * 8)
    return 9 + 2 * ember
  }
  function rabbitHole(age: number) {
    const speed = 300
    return speed * age
  }
  function starlight(time: number) {
    const wave = cos(time / 3)
    return 0.6 + wave * 0.16
  }
  function aurora(t: number) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    for (let k = 0; k < 2; k++) {
      const ribbon = ctx.createLinearGradient(0, -45, 0, 3)
      ribbon.addColorStop(0, '#5c49ce00')
      ribbon.addColorStop(0.4, '#9392f32a')
      ribbon.addColorStop(0.89, k ? '#649aff66' : '#42f5ba95')
      ribbon.addColorStop(0.94, k ? '#9d74da66' : '#59f4beac')
      ribbon.addColorStop(1, '#2cdcff00')
      ctx.fillStyle = ribbon
      for (let x = 15; x < 398; x++) {
        const y = round(velaris(x + k * 31, t) - k * 11 + 7 * sin(x * 0.016 + t * 0.2))
        const peak = field(x * 0.042 + t * 0.12, 3)
        ctx.globalAlpha = cap(
          (0.27 + peak * 0.68 + noise(x, 7) * 0.28) *
            starlight(t) *
            (k ? 0.72 : 1) *
            smooth((abs(x - 249) - 25) / 65),
        )
        ctx.save()
        ctx.translate(x, y)
        ctx.fillRect(0, -45, 1, 48)
        ctx.restore()
      }
    }
    ctx.restore()
  }
  function camp(t: number) {
    const night = '#160f23'
    poly([281, 195, 311, 184, 365, 180, 390, 188, 383, 206, 312, 201], night)
    oval(346, 193, 45, 6, '#3e2136')
    halo(338, 183, 40, '#ff7d3560')
    line(300, 194, 324, 157, '#976e66')
    line(362, 155, 382, 192, '#976e66')
    poly([304, 193, 324, 156, 359, 157, 376, 190, 347, 194], '#a64b36')
    poly([324, 156, 359, 157, 376, 190, 347, 194], '#ef8b48')
    poly([324, 156, 352, 189, 367, 189, 359, 158], '#ffaf53')
    poly([305, 192, 324, 156, 347, 194], '#ffcf76')
    poly([315, 192, 324, 163, 337, 193], '#4b2438')
    poly([324, 163, 330, 191, 336, 193], '#8f3934')
    line(324, 156, 347, 193, '#fff1ac')
    line(296, 154, 296, 193, '#271733', 2)
    line(378, 143, 378, 192, '#271733', 2)
    for (let i = 0; i <= 82; i++) {
      const x = i + 296,
        y = 154 - i * 0.13 + sin((i * PI) / 82) * 14
      dot(x, y, night)
      if (i % 9 === 4) {
        rect(x, y, 1, 3, night)
        halo(x, y + 3, 8, '#ffac36b0')
        ctx.globalAlpha = lumos(t + i)
        oval(x, y + 3, 1.5, 1.6, '#fff4b7')
        ctx.globalAlpha = 1
      }
    }
    halo(293, 192, 24, '#fe6925c4')
    line(287, 198, 298, 196, night, 2)
    line(288, 196, 298, 198, night, 2)
    for (let i = -4; i <= 4; i++) {
      const h = lightGondor(t + i * 0.07) * (1 - abs(i) * 0.15) + sin(t * 15 + i * 1.4) * 2
      line(293 + i, 196, 293 + i + sin(t * 7 + i), 196 - h, '#ff812c')
      line(293 + i * 0.7, 196, 293 + i * 0.7, 196 - h * 0.6, '#ffdf72')
    }
    for (let j = 0; j < 9; j++) {
      const f = (t * 0.75 + j * 0.31) % 1
      dot(292 + sin(t + j * 27) * 5, 191 - f * 17, '#ffb555')
      dot(291 + cos(t * 4 + j) * 7, 202 + j * 2, '#ff975366', 2 + sin(t * 6 + j))
    }
  }
  function particles(t: number, p: Palette) {
    const cx = 249
    for (let i = 0; i < 95; i++) {
      const u = sin(i * 5.3 + t * (0.7 + noise(i, 1)))
      const x = noise(i, 12) * W,
        y = noise(i, 9) * 103
      if ((x - cx) ** 2 + (y - 76) ** 2 > 2400 && u > 0.37) {
        ctx.globalAlpha = u * 0.74
        if (i % 9 === 0) star(x, y, p.sun, 1)
        else dot(x, y, p.sun)
      }
    }
    for (let i = 0; i < 98; i++) {
      const f = sin(t * (1 + noise(i, 2)) + i * 8.3)
      ctx.globalAlpha = 0.49 + 0.39 * f
      dot(
        cx + (noise(i, 55) - 0.5) * (25 + i * 0.81) + sin(i + t * 0.63) * 5,
        165 + noise(i, 77) * 51,
        p.sun,
        1 + noise(i, 80) * 5,
      )
    }
    for (let i = 0; i < 36; i++) {
      const x = (noise(i, 88) * W + t * 3 + sin(t * 0.66 + i) * 12) % W,
        y = 128 + noise(i, 13) * 90 + sin(i * 7.9 + t) * 5
      ctx.globalAlpha = 0.5 + sin(i * 23 + t * 1.5) * 0.44
      if (i % 3 === 0) halo(x, y, 5, '#ffbc6755')
      dot(x, y, '#ffde8f', i % 7 === 0 ? 2 : 1)
    }
    ctx.globalAlpha = 1
    const a = t % 11
    if (a < 1.55) {
      for (let j = 0; j < 44; j++) {
        ctx.globalAlpha = (1 - j / 44) * sin((a / 1.55) * PI)
        dot(343 - a * 94 + j, 13 + a * 44 - j * 0.47, p.sun, 2)
      }
      ctx.globalAlpha = 1
    }
  }

  function pulse(t: number, x: number, y: number, c: string) {
    const r = rabbitHole(t)
    for (let i = 0; i < 310; i++) {
      const a = i * 0.73,
        q = r + noise(i, 86) * 8
      ctx.globalAlpha = (1 - t / 1.65) * noise(i, 9) * 0.9
      dot(x + cos(a) * q, y + sin(a) * q, c, i % 5 === 0 ? 3 : 1)
    }
    ctx.globalAlpha = 1
  }

  function draw(index: number, time: number) {
    ctx.drawImage(scenes[index]!, 0, 0)
    if (index === 0) aurora(time)
    particles(time, palette[index]!)
    if (index === 1) {
      ctx.save()
      ctx.translate(181, 56)
      ctx.scale(0.63, 0.63)
      camp(time)
      ctx.restore()
    }
  }
  return { draw, pulse }
}
