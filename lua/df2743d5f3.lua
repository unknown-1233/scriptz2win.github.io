-- scriptz2win example: simple FPS counter
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local player = Players.LocalPlayer

local gui = Instance.new("ScreenGui")
gui.Name = "S2WFpsCounter"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local label = Instance.new("TextLabel")
label.Size = UDim2.fromOffset(110, 28)
label.Position = UDim2.fromOffset(12, 12)
label.BackgroundColor3 = Color3.fromRGB(10, 14, 23)
label.BackgroundTransparency = 0.25
label.TextColor3 = Color3.fromRGB(53, 224, 142)
label.Font = Enum.Font.Code
label.TextSize = 15
label.Text = "FPS: --"
label.Parent = gui

local frames, elapsed = 0, 0
RunService.RenderStepped:Connect(function(dt)
    frames += 1
    elapsed += dt
    if elapsed >= 0.5 then
        label.Text = string.format("FPS: %d", math.floor(frames / elapsed + 0.5))
        frames, elapsed = 0, 0
    end
end)
