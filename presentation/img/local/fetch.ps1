# Fetches the real material for page 03A into img/local/tools/. The files stay on this computer: git ignores them.
# Read README.md in this folder for the conditions of use.
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $here 'tools'; New-Item -ItemType Directory -Force $out | Out-Null
$vw = 'https://app-help.vectorworks.net/2026/eng/VW2026_Guide/'
$sq = 'https://images.squarespace-cdn.com/content/v1/611ffd4b87c1b24b98fabb3e/'
$pp = 'https://api.pollinator.art/images/high/media/pages/'
$files = [ordered]@{
  'vw_area.png'      = $vw + 'Plants2/LandscapeArea_ex.png'
  'vw_area2.png'     = $vw + 'Plants2/CreateLandscapeArea.png'
  'vw_massing.png'   = $vw + 'Plants1/PlantMassingCreation.png'
  'vw_data.png'      = $vw + 'Plants1/PlantData_ColumnFilter.png'
  'lk_workflow.png'  = $sq + 'dd942ad4-9707-45ea-888e-fe44c06bad2d/Screenshot+2024-08-07+232628.png?format=2500w'
  'lk_sun.png'       = $sq + '1633891571894-JL0UT6GZ9CZJXU0AAPH2/2020-10-24+%286%29.png?format=750w'
  'lk_pattern.png'   = $sq + 'e070ce91-f4f3-4603-ad3d-724aa9a9e485/Screenshot+2025-01-02+180153.png?format=750w'
  'pp_plan.webp'     = $pp + 'about/how-it-works/ce70415d8d-1793371871/800-x-1280-2d-dot-plan.jpg.webp'
  'pp_plants.webp'   = $pp + 'about/how-it-works/411909e295-1793371871/800-x-1280-aster-amellus-king-george-and-verbascum-nigrum.jpg.webp'
  'pp_garden.png'    = $pp + 'about/living-artworks/c3ab6548f6-1793371903/800-x-1280-still06.png'
  'pp_painting.webp' = $pp + 'about/living-artworks/d99185a318-1793371903/digital-painting_cropped.jpg.webp'
}
$ProgressPreference = 'SilentlyContinue'
foreach ($k in $files.Keys) {
  try { Invoke-WebRequest -Uri $files[$k] -OutFile (Join-Path $out $k) -UserAgent 'Mozilla/5.0' -TimeoutSec 60 -ErrorAction Stop; "ok   $k" }
  catch { "FAIL $k : $($_.Exception.Message)" }
}
