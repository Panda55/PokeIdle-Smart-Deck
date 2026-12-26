param([int]$RootId,[string]$Phase)
$ErrorActionPreference='Stop'
$root=Get-Process -Id $RootId
if($Phase -eq 'hide'){
 Add-Type 'using System.Runtime.InteropServices;public class SDWindow{[DllImport("user32.dll")]public static extern bool ShowWindowAsync(System.IntPtr h,int n);}'
 if(!$root.MainWindowHandle.ToInt64()){throw 'No window'}
 [void][SDWindow]::ShowWindowAsync($root.MainWindowHandle,6)
 exit
}
$tree=Get-CimInstance Win32_Process -Property ParentProcessId,ProcessId
$ids=@($RootId)
do {
 $new=@($tree|Where-Object {$_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids}|ForEach-Object {$_.ProcessId})
 $ids+=$new
}while($new.Count)
$rows=@(Get-Process -Id $ids -ErrorAction SilentlyContinue|ForEach-Object {
 @{id=$_.Id;cpu=$_.TotalProcessorTime.TotalSeconds;ram=$_.WorkingSet64/1MB;privateMB=$_.PrivateMemorySize64/1MB}
})
@{at=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();rows=$rows}|ConvertTo-Json -Depth 4 -Compress
