shader_type spatial;

uniform vec4 base_color : source_color;
uniform bool stone = false;
uniform float lamp_fill = 0.0;
varying vec2 floor_position;

void vertex() {
	floor_position = VERTEX.xz;
}

float cell_random(vec2 cell) {
	return fract(sin(dot(cell, vec2(27.31, 92.17))) * 6538.29);
}

float joint(float coordinate, float width) {
	float edge = min(fract(coordinate), 1.0 - fract(coordinate));
	float blur = clamp(fwidth(coordinate) * 0.7, 0.001, 0.12);
	return 1.0 - smoothstep(width, width + blur, edge);
}

void fragment() {
	vec2 point = floor_position + vec2(3.0);
	float variation;
	float seams;
	if (stone) {
		vec2 tile = point / 0.58;
		float mineral = sin(point.x * 9.0 + point.y * 7.0 + 1.8 * sin(point.y * 8.0));
		variation = 0.97 + 0.075 * cell_random(floor(tile)) + mineral * 0.018;
		seams = max(joint(tile.x, 0.008), joint(tile.y, 0.008)) * 0.16;
		ROUGHNESS = 0.81;
	} else {
		float across = point.y / 0.29;
		float row = floor(across);
		float along = (point.x + mod(row, 4.0) * 0.41) / 1.48;
		float grain_phase = point.y * 145.0 + sin(point.x * 7.0 + row) * 1.45;
		float grain = sin(grain_phase) + 0.35 * sin(grain_phase * 2.21 + point.x * 12.0);
		float grain_visible = 1.0 - smoothstep(0.3, 2.6, fwidth(grain_phase));
		float broad_grain = sin(point.y * 39.0 + sin(point.x * 7.0 + row) * 1.85);
		variation = 0.967 + 0.084 * cell_random(vec2(floor(along), row)) +
			broad_grain * 0.018 + grain * grain_visible * 0.023;
		float end = min(fract(along), 1.0 - fract(along));
		float end_joint = 1.0 - smoothstep(0.002, 0.006 + fwidth(point.x) * 0.5, end);
		seams = max(joint(across, 0.007) * 0.20, end_joint * 0.15);
		ROUGHNESS = 0.84;
	}
	float skirting = 3.0 - max(abs(floor_position.x), abs(floor_position.y));
	float bounce = mix(0.81, 1.0, smoothstep(0.0, 0.46, skirting));
	ALBEDO = base_color.rgb * variation * (1.0 - seams) * bounce;
	SPECULAR = 0.22;
	EMISSION = vec3(1.0, 0.67, 0.39) * lamp_fill * variation;
}
