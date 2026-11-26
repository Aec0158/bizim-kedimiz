shader_type spatial;

uniform vec4 base_color : source_color;
uniform int pattern = -1;
varying vec3 local_position;
varying vec3 world_position;
varying vec3 world_normal;

void vertex() {
	local_position = VERTEX;
	world_position = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	world_normal = normalize(MODEL_NORMAL_MATRIX * NORMAL);
}

float wallpaper_ink(vec2 point) {
	vec2 cell = fract(point * 3.0);
	vec2 d = abs(cell - 0.5);
	if (pattern == 1) { return 1.0 - smoothstep(0.059, 0.085, length(d)); }
	if (pattern == 2) {
		return (1.0 - smoothstep(0.018, 0.035, min(d.x, d.y))) *
			(1.0 - smoothstep(0.098, 0.135, max(d.x, d.y)));
	}
	if (pattern == 3) {
		float brick_row = point.y * 5.0;
		vec2 seam = abs(fract(vec2(point.x * 3.0 + floor(brick_row) * 0.5, brick_row) + 0.5) - 0.5);
		return 1.0 - smoothstep(0.014, 0.037, min(seam.x, seam.y));
	}
	if (pattern == 4) {
		vec2 h = (cell - 0.5) * vec2(2.0, -2.0) + vec2(0.0, 0.25);
		float a = dot(h, h) - 0.18;
		return 1.0 - smoothstep(-0.0009, 0.0008, a * a * a - h.x * h.x * h.y * h.y * h.y);
	}
	if (pattern == 5) {
		return 1.0 - smoothstep(0.018, 0.054, abs(cell.y - 0.5 - 0.18 * sin(point.x * 9.0)));
	}
	if (pattern == 6) {
		return 1.0 - smoothstep(0.264, 0.325, d.x * 1.6 + d.y);
	}
	return 0.0;
}

void fragment() {
	vec2 point = vec2(abs(world_normal.z) > 0.5 ? world_position.x : world_position.z, local_position.y);
	float plaster = 0.987 + 0.013 * sin(point.x * 15.0 + sin(point.y * 19.0)) * sin(point.y * 25.0);
	vec3 tint = base_color.rgb * plaster;
	if (pattern == 0) {
		// Recessed lower panels and a narrow rail, with a wide, quiet plaster surface above.
		float lower = 1.0 - smoothstep(0.69, 0.704, point.y);
		float edge = min(0.42 - abs(fract(point.x / 0.92) - 0.5), min(point.y - 0.164, 0.61 - point.y));
		float inset = smoothstep(0.006, 0.026, edge);
		float rail = smoothstep(0.652, 0.667, point.y) * (1.0 - smoothstep(0.697, 0.707, point.y));
		tint *= 1.0 - lower * (0.088 + inset * 0.041);
		tint = mix(tint, base_color.rgb * 1.013, rail);
	} else if (pattern > 0) {
		tint *= 1.0 - wallpaper_ink(point) * 0.10;
	}
	float distance_to_trim = min(local_position.y, 2.34 - local_position.y);
	tint *= mix(0.85, 1.0, smoothstep(0.025, 0.36, distance_to_trim));
	ALBEDO = tint;
	ROUGHNESS = 0.94;
	SPECULAR = 0.17;
}
