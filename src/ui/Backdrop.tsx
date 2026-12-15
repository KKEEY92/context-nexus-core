import { useEffect, useRef } from 'react'

// Decorative light field only. All graph geometry lives in the foreground SVG.
const vertex = 'attribute vec2 p; void main(){gl_Position=vec4(p,0.,1.);}'
const fragment = `
precision highp float;
uniform vec2 size;
uniform float time;
float randomCell(vec2 p){return fract(sin(dot(p,vec2(12.99,76.21)))*4353.49);}
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  float t=time*0.18;
  float slope=0.25+uv.x*.46+.17*sin(5.*uv.x+t);
  float veil=exp(-4.5*abs(uv.y-slope));
  vec3 c=mix(vec3(.091,.059,.203),vec3(.014,.117,.141),smoothstep(.15,.94,uv.x));
  vec2 coord=gl_FragCoord.xy/38.;
  float id=randomCell(floor(coord));
  vec2 grain=fract(coord)-vec2(.1+.8*id,.12+.76*randomCell(floor(coord)+1.));
  float dust=(1.-smoothstep(.0,.034,length(grain)))*(.55+.45*sin(t*4.+id*31.))*step(.55,id);
  gl_FragColor=vec4(c*(.17+.75*veil)+vec3(.38,.47,.70)*dust,1.);
}`
export function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' })
    if (!gl) return
    const program = gl.createProgram()!
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      return
    }
    gl.useProgram(program)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const coord = gl.getAttribLocation(program, 'p')
    gl.vertexAttribPointer(coord, 2, gl.FLOAT, false, 0, 0)
    gl.enableVertexAttribArray(coord)
    const time = gl.getUniformLocation(program, 'time')
    const size = gl.getUniformLocation(program, 'size')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let last = -100
    const draw = (t: number) => {
      if (t - last > 65 || !t) {
        gl.uniform1f(time, reduced.matches ? 0 : t / 1000)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        last = t
      }
      if (!reduced.matches && !document.hidden) frame = requestAnimationFrame(draw)
    }
    function refresh() {
      cancelAnimationFrame(frame)
      canvas.width = canvas.clientWidth
      canvas.height = canvas.clientHeight
      gl!.viewport(0, 0, canvas.width, canvas.height)
      gl!.uniform2f(size, canvas.width, canvas.height)
      draw(0)
    }
    const observer = new ResizeObserver(refresh)
    observer.observe(canvas)
    reduced.addEventListener('change', refresh)
    document.addEventListener('visibilitychange', refresh)
    refresh()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', refresh)
      document.removeEventListener('visibilitychange', refresh)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    }
  }, [])
  return <canvas aria-hidden="true" className="aurora" ref={ref} />
}
