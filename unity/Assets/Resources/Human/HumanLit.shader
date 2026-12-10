// İnsan karakterleri için URP ışıklı malzeme. Doku kendi rengiyle ya da seçilen renge boyanarak
// (parlaklık deseni korunur) kullanılır; cilt için yumuşak ışık sarması, saç için alfa kesme ve çift yüz.
Shader "BizimKedimiz/HumanLit"
{
    Properties
    {
        _BaseMap ("Doku", 2D) = "white" {}
        _Tint ("Renk", Color) = (1, 1, 1, 1)
        _Recolor ("Yeniden boya", Range(0, 1)) = 0
        _LumMean ("Ortalama parlaklık", Float) = 0.5
        _Cutoff ("Alfa kesme", Range(0, 1)) = 0
        _Smoothness ("Pürüzsüzlük", Range(0, 1)) = 0.3
        _Wrap ("Işık sarması", Range(0, 1)) = 0
        _Sheen ("Parlama", Range(0, 1)) = 0
        [Enum(UnityEngine.Rendering.CullMode)] _Cull ("Yüz", Float) = 2
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry" }

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
        CBUFFER_START(UnityPerMaterial)
            float4 _BaseMap_ST;
            half4 _Tint;
            half _Recolor;
            half _LumMean;
            half _Cutoff;
            half _Smoothness;
            half _Wrap;
            half _Sheen;
            half _Cull;
        CBUFFER_END

        half4 Albedo(float2 uv)
        {
            half4 tex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, uv);
            half lum = dot(tex.rgb, half3(0.299, 0.587, 0.114));
            half3 painted = _Tint.rgb * clamp(lum / max(_LumMean, 0.02), 0, 1.7);
            half3 rgb = lerp(tex.rgb * _Tint.rgb, painted, _Recolor);
            return half4(rgb, tex.a);
        }
        ENDHLSL

        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Cull [_Cull]
            ZWrite On
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _ADDITIONAL_LIGHTS_VERTEX _ADDITIONAL_LIGHTS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile_fog
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; float2 uv : TEXCOORD0; };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                float3 normalWS : TEXCOORD1;
                float2 uv : TEXCOORD2;
                half fog : TEXCOORD3;
            };

            Varyings vert(Attributes input)
            {
                Varyings o;
                VertexPositionInputs p = GetVertexPositionInputs(input.positionOS.xyz);
                o.positionCS = p.positionCS;
                o.positionWS = p.positionWS;
                o.normalWS = TransformObjectToWorldNormal(input.normalOS);
                o.uv = TRANSFORM_TEX(input.uv, _BaseMap);
                o.fog = ComputeFogFactor(p.positionCS.z);
                return o;
            }

            half3 Shade(Light light, half3 albedo, float3 n, float3 v, half spec)
            {
                half ndl = dot(n, light.direction);
                half diffuse = saturate((ndl + _Wrap) / (1 + _Wrap));
                half3 color = albedo * diffuse;
                // Cilt: gölge kenarında hafif kırmızımsı geçiş (ucuz yüzey altı saçılma hissi).
                color += albedo * half3(0.35, 0.08, 0.04) * _Wrap * saturate(1 - abs(ndl) * 2) * 0.6;
                float3 h = normalize(light.direction + v);
                half gloss = exp2(10 * _Smoothness + 1);
                color += spec * pow(saturate(dot(n, h)), gloss) * saturate(ndl) * (gloss + 8) / 50;
                return color * light.color * (light.distanceAttenuation * light.shadowAttenuation);
            }

            half4 frag(Varyings input, bool front : SV_IsFrontFace) : SV_Target
            {
                half4 albedo = Albedo(input.uv);
                clip(albedo.a - _Cutoff);
                float3 n = normalize(input.normalWS) * (front ? 1 : -1);
                float3 v = normalize(GetCameraPositionWS() - input.positionWS);
                half spec = lerp(0.04, 0.35, _Smoothness);

                float4 shadowCoord = TransformWorldToShadowCoord(input.positionWS);
                Light main = GetMainLight(shadowCoord);
                half3 color = Shade(main, albedo.rgb, n, v, spec);
                #if defined(_ADDITIONAL_LIGHTS)
                uint count = GetAdditionalLightsCount();
                for (uint i = 0; i < count; i++)
                    color += Shade(GetAdditionalLight(i, input.positionWS), albedo.rgb, n, v, spec);
                #endif
                color += albedo.rgb * SampleSH(n);
                half fresnel = pow(1 - saturate(dot(n, v)), 4);
                color += fresnel * _Sheen * SampleSH(n) * 0.6;
                color = MixFog(color, input.fog);
                return half4(color, 1);
            }
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode" = "ShadowCaster" }
            ZWrite On
            ColorMask 0
            Cull [_Cull]
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"
            float3 _LightDirection;
            float3 _LightPosition;
            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float2 uv : TEXCOORD0; };
            Varyings vert(Attributes input)
            {
                Varyings o;
                float3 positionWS = TransformObjectToWorld(input.positionOS.xyz);
                float3 normalWS = TransformObjectToWorldNormal(input.normalOS);
                #if _CASTING_PUNCTUAL_LIGHT_SHADOW
                float3 lightDirection = normalize(_LightPosition - positionWS);
                #else
                float3 lightDirection = _LightDirection;
                #endif
                float4 positionCS = TransformWorldToHClip(ApplyShadowBias(positionWS, normalWS, lightDirection));
                #if UNITY_REVERSED_Z
                positionCS.z = min(positionCS.z, UNITY_NEAR_CLIP_VALUE);
                #else
                positionCS.z = max(positionCS.z, UNITY_NEAR_CLIP_VALUE);
                #endif
                o.positionCS = positionCS;
                o.uv = TRANSFORM_TEX(input.uv, _BaseMap);
                return o;
            }
            half4 frag(Varyings input) : SV_Target
            {
                clip(SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.uv).a - _Cutoff);
                return 0;
            }
            ENDHLSL
        }

        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode" = "DepthOnly" }
            ZWrite On
            ColorMask R
            Cull [_Cull]
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            struct Attributes { float4 positionOS : POSITION; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float2 uv : TEXCOORD0; };
            Varyings vert(Attributes input) { Varyings o; o.positionCS = TransformObjectToHClip(input.positionOS.xyz); o.uv = TRANSFORM_TEX(input.uv, _BaseMap); return o; }
            half frag(Varyings input) : SV_Target { clip(SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.uv).a - _Cutoff); return 0; }
            ENDHLSL
        }
    }
}
