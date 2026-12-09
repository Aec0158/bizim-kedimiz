// Mini oyun sahneleri için pastel, sahne ışığından bağımsız gölgelendirme (referans videolardaki yumuşak oyuncak görünümü).
Shader "BizimKedimiz/ArcadeToon"
{
    Properties
    {
        _Color ("Renk", Color) = (1, 1, 1, 1)
        _Shade ("Gölge tonu", Color) = (0.78, 0.72, 0.86, 1)
        _MainTex ("Doku", 2D) = "white" {}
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
                half _Glow;
            CBUFFER_END

            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float3 normalWS : TEXCOORD0; float3 positionWS : TEXCOORD1; float2 uv : TEXCOORD2; };

            Varyings vert(Attributes input)
            {
                Varyings output;
                VertexPositionInputs position = GetVertexPositionInputs(input.positionOS.xyz);
                output.positionCS = position.positionCS;
                output.positionWS = position.positionWS;
                output.normalWS = TransformObjectToWorldNormal(input.normalOS);
                output.uv = TRANSFORM_TEX(input.uv, _MainTex);
                return output;
            }

            half4 frag(Varyings input) : SV_Target
            {
                float3 n = normalize(input.normalWS);
                float3 light = normalize(float3(-0.35, 0.9, -0.45));
                half wrap = saturate(dot(n, light) * 0.5 + 0.5);
                half3 albedo = _Color.rgb * SAMPLE_TEXTURE2D(_MainTex, sampler_MainTex, input.uv).rgb;
                half3 colour = lerp(albedo * _Shade.rgb, albedo, smoothstep(0.2, 0.9, wrap));
                float3 view = normalize(GetCameraPositionWS() - input.positionWS);
                half rim = pow(1.0 - saturate(dot(n, view)), 3.0);
                colour = colour * 1.07 + rim * 0.2 + saturate(n.y) * 0.04;
                colour = lerp(colour, half3(1, 0.97, 0.86), _Glow * 0.55);
                return half4(colour, 1);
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
