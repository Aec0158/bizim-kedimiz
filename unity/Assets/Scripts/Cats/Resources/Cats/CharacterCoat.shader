Shader "BizimKedimiz/CharacterCoat"
{
    Properties
    {
        _BaseMap("Albedo", 2D) = "white" {}
        _Regions("Regions", 2D) = "black" {}
        _Patterns("Patterns", 2D) = "black" {}
        _Fur("Fur", Vector) = (0.96,0.63,0.3,1)
        _Fur2("Fur gradient", Vector) = (0.96,0.63,0.3,1)
        _Stripe("Stripe", Vector) = (0.85,0.45,0.2,1)
        _Cream("Cream", Vector) = (0.99,0.95,0.89,1)
        _LeftEye("Left iris", Vector) = (0.2,0.5,0.4,1)
        _RightEye("Right iris", Vector) = (0.2,0.5,0.4,1)
        _Accent("Accent", Vector) = (1,1,1,1)
        _Mix("Stripe, Van, star, flower", Vector) = (1,0,0,0)
        _Galaxy("Galaxy", Float) = 0
        _Wink("Wink", Float) = 0
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" }
        Pass
        {
            Name "CharacterForward"
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _ADDITIONAL_LIGHTS_VERTEX _ADDITIONAL_LIGHTS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile_fog
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
            TEXTURE2D(_Regions); SAMPLER(sampler_Regions);
            TEXTURE2D(_Patterns); SAMPLER(sampler_Patterns);
            CBUFFER_START(UnityPerMaterial)
                float4 _Fur, _Fur2, _Stripe, _Cream, _LeftEye, _RightEye, _Accent, _Mix;
                float _Galaxy, _Wink;
            CBUFFER_END

            struct Attributes { float4 position : POSITION; float3 normal : NORMAL; float2 uv : TEXCOORD0; };
            struct Varyings
            {
                float4 clip : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                float2 uv : TEXCOORD2;
                half4 fogAndVertexLight : TEXCOORD3;
            };

            Varyings Vert(Attributes input)
            {
                Varyings output;
                output.world = TransformObjectToWorld(input.position.xyz);
                output.clip = TransformWorldToHClip(output.world);
                output.normal = TransformObjectToWorldNormal(input.normal);
                output.uv = input.uv;
                output.fogAndVertexLight = half4(ComputeFogFactor(output.clip.z), VertexLighting(output.world, output.normal));
                return output;
            }

            half4 Frag(Varyings input) : SV_Target
            {
                float3 source = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.uv).rgb;
                #ifndef UNITY_COLORSPACE_GAMMA
                source = LinearToSRGB(source);
                #endif
                float4 region = SAMPLE_TEXTURE2D(_Regions, sampler_Regions, input.uv);
                float4 pattern = SAMPLE_TEXTURE2D(_Patterns, sampler_Patterns, input.uv);
                float luma = dot(source, float3(.3,.59,.11));
                float stripe = (1-smoothstep(.80,.97,luma/.6912))*_Mix.x;
                float3 fur = lerp(lerp(_Fur.rgb,_Fur2.rgb,_Galaxy*pattern.a),_Stripe.rgb,stripe);
                fur = lerp(fur,lerp(_Accent.rgb,_Accent.rgb*.82,stripe),_Mix.y*region.a);
                float3 colour = lerp(source,fur,region.r);
                colour = lerp(colour,_Cream.rgb*clamp(luma/.94,.86,1.04),region.g);
                bool left = input.uv.x < .5;
                float2 eyeCenter = float2(left ? 217.5 : 294.5,115.5);
                float2 d = (float2(input.uv.x,1-input.uv.y)*512-eyeCenter)/float2(18.5,27);
                float3 eye = left ? _LeftEye.rgb : _RightEye.rgb;
                float3 iris = eye*lerp(1.15,.5,smoothstep(-.7,.9,d.y));
                iris *= 1-.4*smoothstep(.72,1,length(d));
                iris = lerp(iris,float3(.07,.05,.07),.92*(1-smoothstep(.85,1,length(d/float2(.34,.66)))));
                colour = lerp(colour,saturate(iris),region.b);
                float lid = (left ? 1 : 0)*_Wink*(1-smoothstep(1,1.15,length(d)));
                float arc = (1-smoothstep(.09,.17,abs(d.y-.1+.35*d.x*d.x)))*(1-smoothstep(.75,.9,abs(d.x)));
                colour = lerp(colour,lerp(_Fur.rgb,float3(.12,.09,.1),arc),lid);
                colour = lerp(colour,_Accent.rgb,_Mix.z*pattern.r);
                colour = lerp(colour,float3(1,.97,.98),_Mix.w*smoothstep(.05,.7,pattern.g));
                colour = lerp(colour,float3(.93,.62,.72),_Mix.w*(1-smoothstep(.3,.75,pattern.g))*step(.05,pattern.g)*.6);
                colour = lerp(colour,float3(1,.96,.82),_Galaxy*pattern.b);
                #ifndef UNITY_COLORSPACE_GAMMA
                colour = SRGBToLinear(saturate(colour));
                #endif

                InputData lighting = (InputData)0;
                lighting.positionWS = input.world;
                lighting.normalWS = NormalizeNormalPerPixel(input.normal);
                lighting.viewDirectionWS = GetWorldSpaceNormalizeViewDir(input.world);
                lighting.shadowCoord = TransformWorldToShadowCoord(input.world);
                lighting.bakedGI = SampleSH(lighting.normalWS);
                lighting.vertexLighting = input.fogAndVertexLight.yzw;
                lighting.normalizedScreenSpaceUV = GetNormalizedScreenSpaceUV(input.clip);
                SurfaceData surface = (SurfaceData)0;
                surface.albedo = colour;
                surface.smoothness = lerp(.22,.86,region.b);
                surface.occlusion = 1;
                surface.alpha = 1;
                half4 result = UniversalFragmentPBR(lighting,surface);
                result.rgb = MixFog(result.rgb,input.fogAndVertexLight.x);
                return result;
            }
            ENDHLSL
        }
        UsePass "Universal Render Pipeline/Lit/ShadowCaster"
        UsePass "Universal Render Pipeline/Lit/DepthOnly"
    }
}
