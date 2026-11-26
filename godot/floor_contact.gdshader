shader_type spatial;
render_mode unshaded, depth_draw_never;

uniform float opacity = 0.25;
uniform float rounded = 1.0;
uniform vec4 ink : source_color = vec4(0.14, 0.105, 0.09, 1.0);

void fragment() {
	vec2 point = abs(UV * 2.0 - 1.0);
	float box_distance = max(point.x, point.y) + 0.25 * min(point.x, point.y);
	float distance_to_edge = mix(box_distance, length(point), rounded);
	float penumbra = 1.0 - smoothstep(0.34, 1.0, distance_to_edge);
	float contact = 1.0 - smoothstep(0.1, 0.69, distance_to_edge);
	ALBEDO = ink.rgb;
	ALPHA = opacity * (0.60 * penumbra + 0.40 * contact);
}
