on run argv
    set destination to POSIX file (item 1 of argv)
    if application id "com.apple.Music" is not running then return false
    tell application id "com.apple.Music"
        set playingTrack to current track
        if name of playingTrack is not (item 2 of argv) then return false
        if artist of playingTrack is not (item 3 of argv) then return false
        if not (exists artwork 1 of playingTrack) then return false
        set cover to raw data of artwork 1 of playingTrack
    end tell
    set fileHandle to open for access destination with write permission
    try
        write cover to fileHandle
    on error errorMessage number errorNumber
        close access fileHandle
        error errorMessage number errorNumber
    end try
    close access fileHandle
    return true
end run
