import type { Frame, Look } from "./scenes";

// Each vertex stores its horizontal position, filament index and ribbon layer.
// The mesh is uploaded once. Audio response and motion update four uniforms.
export function fluxSurface(canvas: HTMLCanvasElement, density: number) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const program = gl.createProgram();
  const shader = (kind: number, source: string) => {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(program, s);
    gl.deleteShader(s);
  };
  shader(
    gl.VERTEX_SHADER,
    `#version 300 es
  in vec3 point;
  uniform vec4 motion;
  uniform vec2 palette;
  out vec4 tint;
  vec3 rgb(float hue,float light){
    vec3 a=abs(fract(hue+vec3(0.,.666667,.333333))*6.-3.);
    return light+.76*(clamp(a-1.,0.,1.)-.5)*(1.-abs(2.*light-1.));
  }
  void main(){
    float u=point.x,v=point.y,layer=point.z,phase=motion.x*.17+layer*.82;
    float twist=u*6.6+phase+v*2.9,envelope=.12+.20*pow(sin(u*2.8+.3),2.);
    float y=.49+.18*sin(u*6.3+phase+layer*.5)-.13*cos(u*3.1-phase*.3)
      +(v-.5)*envelope*cos(twist)*2.8+(.07+motion.y*.09)*sin(twist*1.7+motion.z*.5);
    gl_Position=vec4((u*1.16-.08)*2.-1.,1.-2.*y,0.,1.);
    float sheen=pow(sin(v*3.14159),3.);
    tint=vec4(rgb((12.+v*25.+layer*4.+palette.x)/360.,min(.95,(.26+sheen*.48+layer*.03)*palette.y)),.24+sheen*.43);
  }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `#version 300 es
  precision mediump float;
  in vec4 tint;out vec4 color;
  void main(){color=tint;}`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const vertices: number[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const n = Math.round((layer === 1 ? 68 : 42) * density);
    for (let j = 0; j < n; j++)
      for (let k = 0; k < 88; k++)
        vertices.push(k / 88, j / n, layer, (k + 1) / 88, j / n, layer);
  }
  const mesh = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, "point");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 0, 0);
  const motion = gl.getUniformLocation(program, "motion"),
    palette = gl.getUniformLocation(program, "palette");
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
  const count = vertices.length / 3;
  return {
    draw(t: number, look: Look, frame: Frame, transparent: boolean) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (transparent) gl.clearColor(0, 0, 0, 0);
      else gl.clearColor(0.081, 0.051, 0.036, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(
        motion,
        t,
        Math.min(1.5, frame.bass * look.sensitivity),
        frame.mid * look.sensitivity,
        0,
      );
      gl.uniform2f(palette, look.hue, look.intensity);
      gl.drawArrays(gl.LINES, 0, count);
    },
    dispose() {
      gl.deleteBuffer(mesh);
      gl.deleteProgram(program);
    },
  };
}
