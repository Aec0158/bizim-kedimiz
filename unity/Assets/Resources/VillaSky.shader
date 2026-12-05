Shader "Bizim Kedimiz/Villa Sky"
{
    Properties
    {
        _Top ("Top", Color) = (.53,.70,.78,1)
        _Bottom ("Bottom", Color) = (.91,.86,.75,1)
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off
        ZWrite Off
        Pass
        {
            CGPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "UnityCG.cginc"
            half4 _Top, _Bottom;
            struct Varyings
            {
                float4 position : SV_POSITION;
                float4 screen : TEXCOORD0;
            };
            Varyings Vert(float4 position : POSITION)
            {
                Varyings output;
                output.position = UnityObjectToClipPos(position);
                output.screen = ComputeScreenPos(output.position);
                return output;
            }
            half4 Frag(Varyings input) : SV_Target
            {
                return lerp(_Bottom, _Top, smoothstep(0, 1, input.screen.y / input.screen.w));
            }
            ENDCG
        }
    }
}
