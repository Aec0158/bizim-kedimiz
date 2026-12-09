// Mini oyun sahneleri için parlak oyuncak plastiği görünümü. Sahne ışığından bağımsızdır:
// sıcak ana ışık + gökyüzü/yer ortam ışığı, yumuşak parlama, kenar ışığı ve köşe gölgesi (vertex rengi).
Shader "BizimKedimiz/ArcadeToon"
{
    Properties
    {
        _Color ("Renk", Color) = (1, 1, 1, 1)
        _Shade ("Gölge tonu", Color) = (0.78, 0.72, 0.86, 1)
        _MainTex ("Doku", 2D) = "white" {}
        _Gloss ("Parlaklık", Range(0, 1)) = 0.55
        _Glow ("Parlama", Range(0, 1)) = 0
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry" }
        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            ZWrite On
            ZTest LEqual
            Cull Back
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            TEXTURE2D(_MainTex); SAMPLER(sampler_MainTex);
            CBUFFER_START(UnityPerMaterial)
                half4 _Color;
                half4 _Shade;
                float4 _MainTex_ST;
                half _Gloss;
                half _Glow;
            CBUFFER_END

            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; float2 uv : TEXCOORD0; half4 color : COLOR; };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 normalWS : TEXCOORD0;
                float3 positionWS : TEXCOORD1;
                float2 uv : TEXCOORD2;
                half occlusion : TEXCOORD3;
            };

            Varyings vert(Attributes input)
            {
                Varyings output;
                VertexPositionInputs position = GetVertexPositionInputs(input.positionOS.xyz);
                output.positionCS = position.positionCS;
                output.positionWS = position.positionWS;
                output.normalWS = TransformObjectToWorldNormal(input.normalOS);
                output.uv = TRANSFORM_TEX(input.uv, _MainTex);
                output.occlusion = input.color.r;
                return output;
            }

            half4 frag(Varyings input) : SV_Target
            {
                float3 n = normalize(input.normalWS);
                float3 v = normalize(GetCameraPositionWS() - input.positionWS);
                float3 key = normalize(float3(-0.45, 0.85, -0.38));
                half3 albedo = _Color.rgb * SAMPLE_TEXTURE2D(_MainTex, sampler_MainTex, input.uv).rgb;

                // Wrapped key light with a coloured (not grey) shadow side, like glossy painted toys.
                half ndl = dot(n, key);
                half wrap = saturate(ndl * 0.55 + 0.45);
                half3 shadowSide = albedo * _Shade.rgb * 0.92;
                half3 lit = lerp(shadowSide, albedo * 1.04, smoothstep(0.1, 0.85, wrap));

                // Gentle sky fill on upward faces keeps tops bright without washing out colour.
                lit += albedo * saturate(n.y) * 0.06;

                // Tight specular highlight plus a thin, subtle rim.
                float3 h = normalize(key + v);
                half spec = pow(saturate(dot(n, h)), lerp(24.0, 120.0, _Gloss)) * (0.12 + 0.55 * _Gloss);
                half fresnel = pow(1.0 - saturate(dot(n, v)), 5.0);
                lit += spec * half3(1.0, 0.98, 0.95);
                lit += fresnel * 0.08;

                // Baked contact occlusion from the mesh (darker towards the base and inner corners).
                lit *= lerp(0.55, 1.0, input.occlusion);
                lit = lerp(lit, half3(1, 0.97, 0.86), _Glow * 0.55);
                return half4(lit, 1);
            }
            ENDHLSL
        }
        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode" = "DepthOnly" }
            ZWrite On
            ColorMask R
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            struct Attributes { float4 positionOS : POSITION; };
            struct Varyings { float4 positionCS : SV_POSITION; };
            Varyings vert(Attributes input) { Varyings o; o.positionCS = TransformObjectToHClip(input.positionOS.xyz); return o; }
            half frag(Varyings input) : SV_Target { return 0; }
            ENDHLSL
        }
    }
}
