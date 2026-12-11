# SyTrafficMonitor For MikroTik

> ⭐ **If you like this project, please support us by giving it a star on GitHub!**

An English and Arabic dashboard that runs directly on your MikroTik router. Monitor live Ethernet traffic, trace VLANs and PPPoE connections through bridges and ports, and review usage history and router alerts.

Designed for all MikroTik devices running **RouterOS 7.25 or later**. Device mode must allow Web Proxy and Scheduler, and TCP port **8082** must be available.

## Installation

1. Save the raw [RSC installer](SyTrafficMonitor-Standalone-1.3.10.rsc) or extract it from the ZIP in [Releases](https://github.com/abdulkader-alrezej0/sy-traffic-monitor/releases/latest). Upload the RSC to **Files** in WinBox.
2. Open **Terminal** and run these commands. Replace `192.168.88.1` with the router's existing management IPv4 address.

   ```routeros
   :global sytmManagementAddress "192.168.88.1"
   /import file-name=SyTrafficMonitor-Standalone-1.3.10.rsc
   ```

3. In **Terminal**, run this command to display the dashboard password. The password appears on the second line.

   ```routeros
   :foreach f in=[/file/find where name="flash/sytm-admin-login.txt" || name="sytm-admin-login.txt"] do={ :put [/file/get $f contents] }
   ```

4. Open the URL printed by the installer and sign in as `admin` with that password.

> [!IMPORTANT]
> **Storage cleanup after uninstall or before a clean reinstall.** Remove the old SyTrafficMonitor configuration first. The commands below permanently erase its saved usage history and dashboard password file, remove the `sytm-site` RAM disk, and restore the previous Web Proxy page if a backup exists. Skip this step for a normal upgrade.

<details>
<summary>Show RouterOS Terminal commands</summary>

```routeros
{
    :if ([:len [/system/script/find where name="sytm-sa-credential" && comment="sytm:standalone:credential"]] > 0) do={
        :error "Remove the previous SyTrafficMonitor configuration before cleaning its files"
    }
    :local base ""
    :if ([:len [/file/find where name="flash" && type="disk"]] > 0) do={ :set base "flash/" }

    :local history ($base . "sytm-history-v1")
    :local owner [/file/find where name=($history . "/owner.txt")]
    :if ([:len $owner] = 1) do={
        :if ([/file/get $owner contents] = "SyTrafficMonitor consumption history v1") do={
            /file/remove [/file/find where name~("^" . $history . "/")]
            /file/remove [/file/find where name=$history && type="directory"]
        }
    }
    :local note [/file/find where name=($base . "sytm-admin-login.txt")]
    :local prefix "SyTraffic Monitor / admin\n"
    :if ([:len $note] = 1) do={
        :if ([:pick [/file/get $note contents] 0 [:len $prefix]] = $prefix) do={ /file/remove $note }
    }
    :local page [/file/find where name=($base . "webproxy/error.html")]
    :local backup [/file/find where name=($base . "sytm-before-proxy-error.html")]
    :if ([:len $page] = 1) do={
        :if ([:typeof [:find [:pick [/file/get $page contents] 0 160] "sytraffic-proxy-v1"]] = "num") do={
            :if ([:len $backup] = 1) do={
                :local original [/file/get $backup contents]
                :if ([:len $original] != [/file/get $backup size]) do={ :error "Could not read the entire Web Proxy backup" }
                /file/set $page contents=$original
                :if ([/file/get $page contents] = $original) do={ /file/remove $backup }
            } else={ /file/remove $page }
        }
    }
    /disk/remove [/disk/find where slot="sytm-site" && type="tmpfs" && comment="sytm:standalone"]
}
```

</details>

## Screenshots

<a href="Screenshots/Screenshot%202026-12-07%20204129.png"><img src="Screenshots/Screenshot%202026-12-07%20204129.png" alt="Live Ethernet traffic and the VLAN and PPPoE connection tree" width="640"></a>

<a href="Screenshots/Screenshot%202026-12-07%20204100.png"><img src="Screenshots/Screenshot%202026-12-07%20204100.png" alt="Administrator sign-in with the language selector" width="640"></a>

<a href="Screenshots/Screenshot%202026-12-07%20210444.png"><img src="Screenshots/Screenshot%202026-12-07%20210444.png" alt="RouterOS terminal showing a successful SyTrafficMonitor installation and the dashboard URL" width="640"></a>
