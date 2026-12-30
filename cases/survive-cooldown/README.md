# Comparing two x64 builds of the Survive dash timer

After a dash, Survive checks whether enough time has passed for the character to dash again. I isolated the [timer](https://github.com/seaboose/Surge/blob/8ec22fafec65c70f8150de9044ec51bb5c6dcfb1/unreal/SurgeMovementLab/Source/SurgeMovementLab/LabCharacter.cpp#L310-L320) to compare the instructions MSVC generated for two implementations of the same C++ rule. Both builds allow a dash when the clock reaches or passes the deadline.

The test below uses finite values. Survive’s [practice and reference profiles](https://github.com/seaboose/Surge/blob/8ec22fafec65c70f8150de9044ec51bb5c6dcfb1/unreal/SurgeMovementLab/Source/SurgeMovementLab/SurviveProfile.h#L17-L18) use four and sixteen seconds respectively. In the game, a dash still in progress can also block another one.

<a name="how-the-plain-build-compares-the-clock-and-deadline"></a>

## Reading the plain x64 build

On Windows x64, this function receives the clock in `xmm0` and the deadline in `xmm1`. For `!(now < deadline)` MSVC emits the following comparison.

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

I gave Qwen3 8B the compiled instructions without the source. It read `now >= deadline` as `now <= deadline`. The rules agree at equality, so testing only the exact deadlines would have hidden the reversal.

| Time against an eight-second deadline | Both compiled timers | Qwen3 8B |
| --- | --- | --- |
| 7.75 s | Wait | Dash |
| 8.00 s | Dash | Dash |
| 8.25 s | Dash | Wait |

Across all three deadlines the model passed 3 of 9 checks per build, before and after feedback. It already reversed the comparison in the plain build, so I couldn’t isolate the effect of the additional instructions.

[Compare the predictions in Insight](https://seaboose.me/insight.html#paper-01-cooldown) · [Read the test results](https://github.com/seaboose/Insight/blob/main/examples/01-cooldown/Worked%20paper.md#L25)
