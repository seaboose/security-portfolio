# Survive’s dash timer clears at the deadline in both x64 builds

I tested the [dash timer from Survive](https://github.com/seaboose/Surge/blob/8ec22fafec65c70f8150de9044ec51bb5c6dcfb1/unreal/SurgeMovementLab/Source/SurgeMovementLab/LabCharacter.cpp#L310-L320) with an eight-second deadline. The isolated timer allowed a dash at eight seconds and refused it a quarter-second earlier. Qwen3 8B got the exact deadline right even though it reversed the comparison.

Eight seconds is a test input. In the game, the [practice and reference profiles](https://github.com/seaboose/Surge/blob/8ec22fafec65c70f8150de9044ec51bb5c6dcfb1/unreal/SurgeMovementLab/Source/SurgeMovementLab/SurviveProfile.h#L17-L18) use four and sixteen seconds respectively. A player who’s already mid-dash can still fail a separate check.

## How the plain build compares the clock and deadline

On Windows x64, `xmm0` holds the current time and `xmm1` holds the deadline in this function. MSVC compiled `!(now < deadline)` into these instructions.

```asm
comisd xmm1, xmm0  ; compare the deadline with the current time
setbe  al          ; return true if the deadline is below or equal (finite inputs)
ret
```

At eight seconds both inputs are equal, so the comparison sets the zero flag and `setbe` returns true in `al`.

## Encoding the result increased the function from 8 to 32 bytes

A volatile local keeps the intermediate store in the optimized build. The conditional move selects `0x5A` for “waiting” if the deadline exceeds the current time. At equality it leaves `0xC3` for “ready”, so the function stores that byte and later returns true.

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

I measured the function sizes with MSVC 19.44.35229 for Windows x64 using `/O2 /fp:precise`. Another compiler version may emit different instructions.

Both executables passed all nine checks. At each deadline (1, 8 or 64 seconds), I tested offsets of −0.25, 0 and +0.25 seconds. All inputs are finite and exactly representable.

## Reproduce the comparison on Windows

Open PowerShell in this directory from a Visual Studio x64 developer shell with the C++ tools installed. The commands build and test both variants of the included source, then show the instructions for `ready`.

```powershell
foreach ($variant in 0, 1) {
    cl /nologo /O2 /fp:precise "/DENCODE_STATE=$variant" "/Focooldown$variant.obj" "/Fecooldown$variant.exe" cooldown.cpp
    if ($LASTEXITCODE) { throw "Build failed for variant $variant" }
    & ".\cooldown$variant.exe"
    if ($LASTEXITCODE) { throw "Boundary check failed for variant $variant (exit $LASTEXITCODE)" }
    dumpbin /nologo /disasm "cooldown$variant.obj" | Select-String '^ready:' -Context 0,9
}
```

## Qwen3 8B passed only the exact deadlines

When I gave Qwen3 the compiled instructions without my source, it read `now >= deadline` as `now <= deadline`. Both rules accept equality, so testing only at the deadline would have given the model full credit.

Each build scored 3/9 before and after feedback. Because the model also misread the plain build, I can’t isolate the effect of the extra instructions.

[Compare the predictions in Insight](https://seaboose.me/insight.html#paper-01-cooldown) · [Read the test results](https://github.com/seaboose/Insight/blob/main/examples/01-cooldown/Worked%20paper.md#L25)
