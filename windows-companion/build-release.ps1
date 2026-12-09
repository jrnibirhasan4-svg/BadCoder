$ErrorActionPreference = "Stop"
dotnet publish ".\BadCoder.BluetoothCompanion.csproj" -c Release -r win-x64 --self-contained true
Write-Host "Publish complete. See bin\Release\net8.0-windows10.0.19041.0\win-x64\publish"
