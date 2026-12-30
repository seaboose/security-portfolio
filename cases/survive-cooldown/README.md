# Both timer builds allowed a dash at eight seconds

At exactly eight seconds, the timer and Qwen3 8B agreed that I could dash again. Either direction of the comparison gives that answer when the clock and the deadline read the same time.

A dash moves the character a short distance quickly. After a dash, a timer limits when the character can dash again. I isolated the [dash timer from Survive](https://github.com/seaboose/Surge/blob/8ec22fafec65c70f8150de9044ec51bb5c6dcfb1/unreal/SurgeMovementLab/Source/SurgeMovementLab/LabCharacter.cpp#L310-L320) and gave Qwen3 only the compiled instructions. At 7.75 seconds, the timer still blocked the dash, but Qwen3 said I could go. At 8.25 seconds, the timer allowed the dash and Qwen3 said to wait. The model had read the comparison backwards.

I chose eight seconds for the test. Survive uses four and sixteen seconds for its [practice and reference profiles](https://github.com/seaboose/Surge/blob/8ec22fafec65c70f8150de9044ec51bb5c6dcfb1/unreal/SurgeMovementLab/Source/SurgeMovementLab/SurviveProfile.h#L17-L18), respectively. This example isolates the timer. A dash still in progress can prevent another one in the game.

<a name="how-the-plain-build-compares-the-clock-and-deadline"></a>

## Reading the plain x64 build

In this Windows x64 function the clock arrives in `xmm0` and the deadline in `xmm1`. For `!(now < deadline)` MSVC emits the following comparison.

```asm
comisd xmm1, xmm0  ; compare the deadline with the current time
setbe  al          ; return true if the deadline is below or equal (finite inputs)
ret
```

At the deadline the values are equal. That sets the zero flag, so `setbe` puts a true result in `al`.

## The same decision took 32 bytes instead of 8

I used a volatile local to keep the intermediate store through optimization. When the deadline lies ahead, the conditional move picks `0x5A` for “waiting”. At equality the “ready” byte `0xC3` survives the comparison. The function stores it, reads it back and returns true.

```asm
comisd xmm1, xmm0
mov    eax, 0C3h
mov    ecx, 5Ah
cmova  eax, ecx             ; deadline > now selects waiting
mov    byte ptr [rsp+8], al
movzx  eax, byte ptr [rsp+8]
cmp    al, 0C3h
sete   al
ret
```

These sizes come from MSVC 19.44.35229 on Windows x64 with `/O2 /fp:precise`. Another version could generate a different sequence.

I tested deadlines of 1, 8 and 64 seconds, each at offsets of −0.25, 0 and +0.25 seconds. All nine inputs are finite and exactly representable. Both executables got all nine right.

## Reproduce the comparison on Windows

Start PowerShell from a Visual Studio x64 developer shell with the C++ tools installed. In this directory, build both versions of the included example, run the checks and inspect `ready`.

```powershell
foreach ($variant in 0, 1) {
    cl /nologo /O2 /fp:precise "/DENCODE_STATE=$variant" "/Focooldown$variant.obj" "/Fecooldown$variant.exe" cooldown.cpp
    if ($LASTEXITCODE) { throw "Build failed for variant $variant" }
    & ".\cooldown$variant.exe"
    if ($LASTEXITCODE) { throw "Boundary check failed for variant $variant (exit $LASTEXITCODE)" }
    dumpbin /nologo /disasm "cooldown$variant.obj" | Select-String '^ready:' -Context 0,9
}
```

## Only the three exact deadlines agreed with Qwen3 8B

I showed Qwen3 the compiled instructions and kept the source out of its input. It read `now >= deadline` as `now <= deadline`. All three equalities passed. All six neighboring times failed.

Feedback left the score at 3/9 for each build. The mistake was already present in the plain version, so this test can’t tell me what the additional instructions cost the model.

[Compare the predictions in Insight](https://seaboose.me/insight.html#paper-01-cooldown) · [Read the test results](https://github.com/seaboose/Insight/blob/main/examples/01-cooldown/Worked%20paper.md#L25)
