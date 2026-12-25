-- scriptz2win example script
local Players = game:GetService("Players")
local MarketplaceService = game:GetService("MarketplaceService")

local info = MarketplaceService:GetProductInfo(game.PlaceId)
print("=== scriptz2win ===")
print("Game:", info.Name)
print("Creator:", info.Creator.Name)
print("Players online:", #Players:GetPlayers())
print("Place ID:", game.PlaceId)
