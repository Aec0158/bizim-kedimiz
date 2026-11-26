shader_type spatial;

uniform vec4 yarn : source_color;
uniform vec4 backing : source_color = vec4(0.90, 0.84, 0.73, 1.0);

void fragment() {
	vec2 edge = abs(UV - 0.5);
	vec2 corner = max(edge - vec2(0.461, 0.45), vec2(0.0));
	if (length(corner * vec2(1.3, 1.0)) > 0.05) {
		discard;
	}
	float border = max(edge.x, edge.y);
	float blur = clamp(fwidth(border), 0.001, 0.045);
	float ribbon = smoothstep(0.413 - blur, 0.413 + blur, border) *
		(1.0 - smoothstep(0.455 - blur, 0.455 + blur, border));
	float binding = smoothstep(0.474 - blur, 0.474 + blur, border);
	vec2 motif = abs(fract(UV * vec2(11.0, 8.0)) - 0.5);
	float diamonds = 1.0 - smoothstep(0.20, 0.28, motif.x + motif.y);
	float inset = 1.0 - smoothstep(0.38, 0.41, border);
	vec3 colour = mix(backing.rgb, yarn.rgb, 0.24 + inset * diamonds * 0.19);
	colour = mix(colour, yarn.rgb * 0.87, ribbon * 0.86 + binding * 0.73);
	vec2 weave = UV * vec2(515.0, 345.0);
	float textile = cos(weave.x) * sin(weave.y);
	float fine = 1.0 - smoothstep(0.50, 1.85, length(fwidth(weave)));
	ALBEDO = colour * (1.0 + textile * fine * 0.048);
	ROUGHNESS = 0.95;
	SPECULAR = 0.16;
}
