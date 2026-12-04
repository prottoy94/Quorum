$base = "http://localhost:4000"
$run = Get-Random
$passed = 0
$failed = 0

function Send-Api($method, $path, $token, $body) {
  $headers = @{}
  if ($token) { $headers["Authorization"] = "Bearer $token" }
  $params = @{ Method = $method; Uri = "$base$path"; Headers = $headers; UseBasicParsing = $true }
  if ($body) {
    $params["Body"] = ($body | ConvertTo-Json)
    $params["ContentType"] = "application/json"
  }
  try {
    $res = Invoke-WebRequest @params
    $data = $null
    if ($res.Content) { $data = $res.Content | ConvertFrom-Json }
    return @{ Status = [int]$res.StatusCode; Data = $data }
  } catch {
    $status = 0
    if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
    $data = $null
    try { $data = $_.ErrorDetails.Message | ConvertFrom-Json } catch {}
    return @{ Status = $status; Data = $data }
  }
}

function Check($name, $actual, $expected) {
  if ("$actual" -eq "$expected") {
    Write-Host "PASS  $name" -ForegroundColor Green
    $script:passed++
  } else {
    Write-Host "FAIL  $name  (expected: $expected, got: $actual)" -ForegroundColor Red
    $script:failed++
  }
}

function New-TestUser($label) {
  $body = @{ name = $label; email = "${label}-${run}@test.com"; password = "pass1234" }
  $r = Send-Api "POST" "/auth/register" $null $body
  return @{ Token = $r.Data.token; Id = $r.Data.user.id }
}

# --- make sure the API is up ---
$health = Send-Api "GET" "/health" $null $null
if ($health.Status -ne 200) {
  Write-Host "API is not running (or the database is down). Start it first." -ForegroundColor Red
  return
}

# --- users ---
$a = New-TestUser "userA"
$b = New-TestUser "userB"
$c = New-TestUser "userC"
$d = New-TestUser "userD"
$e = New-TestUser "userE"
$f = New-TestUser "userF"
Check "6 users registered" (@($a, $b, $c, $d, $e, $f | Where-Object { $_.Token }).Count) 6

# --- create + list ---
$r = Send-Api "POST" "/groups" $a.Token @{ name = "Test Group $run"; description = "created by test script" }
Check "A creates a group" $r.Status 201
$groupId = $r.Data.id
$code = $r.Data.inviteCode
Check "invite code has 6 characters" $code.Length 6

$r = Send-Api "GET" "/groups" $a.Token $null
$mine = @($r.Data | Where-Object { $_.id -eq $groupId })
Check "A sees the group in the list as OWNER" $mine[0].myRole "OWNER"

# --- join rules ---
$r = Send-Api "GET" "/groups/$groupId" $b.Token $null
Check "B (not a member) cannot open the group" $r.Status 403

$r = Send-Api "POST" "/groups/join" $b.Token @{ inviteCode = $code }
Check "B joins with the code" $r.Status 201

$r = Send-Api "POST" "/groups/join" $b.Token @{ inviteCode = $code }
Check "B joining twice is refused" $r.Status 409

$r = Send-Api "POST" "/groups/join" $b.Token @{ inviteCode = "ZZZZZZ" }
Check "wrong invite code gives 404" $r.Status 404

$r = Send-Api "GET" "/groups/$groupId" $b.Token $null
Check "B can open the group now" $r.Status 200
Check "group shows 2 members" @($r.Data.members).Count 2

$r = Send-Api "DELETE" "/groups/$groupId/members/$($a.Id)" $b.Token $null
Check "B (member) cannot remove the owner" $r.Status 403

# --- fill the group to 5, refuse the 6th ---
foreach ($u in @($c, $d, $e)) {
  $r = Send-Api "POST" "/groups/join" $u.Token @{ inviteCode = $code }
  Check "another member joins (group fills up to 5)" $r.Status 201
}
$r = Send-Api "POST" "/groups/join" $f.Token @{ inviteCode = $code }
Check "6th user is refused" $r.Status 409
Check "message says the group is full" $r.Data.message "This group is full"

# --- remove / leave ---
$r = Send-Api "DELETE" "/groups/$groupId/members/$($b.Id)" $a.Token $null
Check "owner removes B" $r.Status 200
$r = Send-Api "GET" "/groups/$groupId" $b.Token $null
Check "B can no longer open the group" $r.Status 403

$r = Send-Api "POST" "/groups/join" $b.Token @{ inviteCode = $code }
Check "B joins again" $r.Status 201
$r = Send-Api "DELETE" "/groups/$groupId/members/$($b.Id)" $b.Token $null
Check "B leaves the group" $r.Status 200

$r = Send-Api "DELETE" "/groups/$groupId/members/$($a.Id)" $a.Token $null
Check "owner cannot leave while others remain" $r.Status 400

# --- cleanup: owner removes everyone, then leaves (group gets deleted) ---
foreach ($u in @($c, $d, $e)) {
  Send-Api "DELETE" "/groups/$groupId/members/$($u.Id)" $a.Token $null | Out-Null
}
$r = Send-Api "DELETE" "/groups/$groupId/members/$($a.Id)" $a.Token $null
Check "last member (the owner) leaves and the group is deleted" $r.Status 200

Write-Host ""
Write-Host "Passed: $passed   Failed: $failed"