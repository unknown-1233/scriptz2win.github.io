-- scriptz2win example: brighter local exposure
local Lighting = game:GetService("Lighting")
local original = Lighting.ExposureCompensation

Lighting.ExposureCompensation = 0.8
print("Brightness raised. Original value:", original)
