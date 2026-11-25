shader_type spatial;
// Premium cat coats on misket's shared albedo (see scripts/prepare-cat-characters.py).
// All colour maths runs on raw sRGB texture values (no source_color hints) so
// the masks match the bake script exactly. The Compatibility renderer (web and
// desktop GL) shades in the same space StandardMaterial3D uses for sRGB
// colours, so ALBEDO takes the sRGB result directly (measured: a flat #e4b04a
// renders as #e4b04a; manual linearisation rendered #c66f0d).
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D albedo_tex : filter_linear_mipmap, repeat_disable;
uniform sampler2D regions_tex : filter_linear_mipmap, repeat_disable;
uniform sampler2D patterns_tex : filter_linear_mipmap, repeat_disable;
uniform vec3 fur = vec3(.96, .63, .30);
uniform vec3 fur2 = vec3(.96, .63, .30);
uniform float drift = 0.0;
uniform vec3 stripe = vec3(.85, .45, .2);
uniform float stripes = 1.0;
uniform vec3 cream = vec3(.99, .95, .89);
uniform vec3 eye_left = vec3(.2, .5, .4);
uniform vec3 eye_right = vec3(.2, .5, .4);
uniform vec3 van = vec3(.91, .58, .29);
uniform float van_amount = 0.0;
uniform vec3 star_colour = vec3(1.0);
uniform float star_amount = 0.0;
uniform vec3 flower_colour = vec3(1.0);
uniform float flower_amount = 0.0;
uniform vec3 speck_colour = vec3(1.0, .97, .8);
uniform float speck_amount = 0.0;
uniform float wink = 0.0;
uniform float glow = 0.0;

const float FUR_BASE = .6912;
const vec2 EYE_L = vec2(217.5, 115.5) / 512.0;
const vec2 EYE_R = vec2(294.5, 115.5) / 512.0;
const vec2 EYE_RADIUS = vec2(18.5, 27.0) / 512.0;

void fragment() {
	vec3 source = texture(albedo_tex, UV).rgb;
	vec4 region = texture(regions_tex, UV);
	vec4 pattern = texture(patterns_tex, UV);
	float luma = dot(source, vec3(.3, .59, .11));
	float shade = luma / FUR_BASE;
	float stripe_t = (1.0 - smoothstep(.80, .97, shade)) * stripes;
	vec3 coat = mix(fur, fur2, drift * pattern.a);
	coat = mix(coat, stripe, stripe_t);
	coat = mix(coat, mix(van, van * .82, stripe_t), van_amount * region.a);
	vec3 colour = mix(source, coat, region.r);
	colour = mix(colour, cream * clamp(luma / .94, .86, 1.04), region.g);

	bool left = UV.x < .5;
	vec2 d = (UV - (left ? EYE_L : EYE_R)) / EYE_RADIUS;
	vec3 eye = left ? eye_left : eye_right;
	vec3 iris = mix(eye * 1.15, eye * .5, smoothstep(-.7, .9, d.y));
	iris *= 1.0 - .4 * smoothstep(.72, 1.0, length(d));
	float pupil = 1.0 - smoothstep(.85, 1.0, length(d / vec2(.34, .66)));
	iris = mix(iris, vec3(.07, .05, .07), pupil * .92);
	colour = mix(colour, min(iris, vec3(1.0)), region.b);

	// Left-eye wink: fur over the eye with a soft closed-lid arc.
	float lid = (left ? 1.0 : 0.0) * wink * (1.0 - smoothstep(1.0, 1.15, length(d)));
	float arc = (1.0 - smoothstep(.09, .17, abs(d.y - .1 + .35 * d.x * d.x))) * (1.0 - smoothstep(.75, .9, abs(d.x)));
	colour = mix(colour, mix(fur, vec3(.12, .09, .1), arc), lid);

	colour = mix(colour, star_colour, star_amount * pattern.r);
	colour = mix(colour, flower_colour, flower_amount * smoothstep(.05, .7, pattern.g));
	colour = mix(colour, flower_colour * vec3(.93, .62, .72), flower_amount * (1.0 - smoothstep(.3, .75, pattern.g)) * step(.05, pattern.g) * .6);
	colour = mix(colour, speck_colour, speck_amount * pattern.b);

	ALBEDO = clamp(colour, 0.0, 1.0);
	ROUGHNESS = mix(.88,.20,region.b);
	SPECULAR = mix(.28,.5,region.b);
	EMISSION = glow * (star_colour * star_amount * pattern.r + speck_colour * speck_amount * pattern.b + eye * region.b * .5);
}
