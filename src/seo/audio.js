// SEO and GEO copy for the Audio tools. Checked against each tool's code.
export default {
  'setlist-planner': {
    "title": "Band Setlist Planner",
    "h1": "Band Setlist Planner",
    "desc": "Time a live set with song lengths and transitions, check the finish time, and print the running order.",
    "intro": "Time a live set with song lengths and transitions, check the finish time, and print the running order.",
    "steps": [
      "Enter the duration and title of each song in playing order.",
      "Set the start time, transition length and available slot.",
      "Read the song start times and copy or print the setlist."
    ],
    "about": [
      "A transition is added between successive songs. The forecast includes the final song’s duration and shows a day offset for a set that crosses midnight."
    ],
    "faq": [
      [
        "Can I change the order of the songs?",
        "Move the lines in the setlist input. The running order and finish time update as you type."
      ]
    ]
  },
  'convert-audio': {
    title: 'Convert Audio Online: MP3, WAV, M4A, FLAC, OGG, OPUS',
    desc: 'Convert audio files to MP3, WAV, M4A, OGG, OPUS or FLAC in your browser. Set bitrate, sample rate and channels, and batch convert. Free, no upload.',
    h1: 'Audio Converter Online',
    intro: 'OneForAll Convert Audio is a free audio converter that runs in your browser. It turns MP3, WAV, M4A, AAC, OGG, OPUS, FLAC, WMA, AIFF, AMR and the sound of video files into MP3, WAV, M4A, OGG, OPUS or FLAC, several files at a time.',
    steps: [
      'Click Choose audio files and select one or more files.',
      'Pick the Output format and the Bitrate.',
      'Optionally set the Sample rate and Channels (stereo or mono).',
      'Click Convert and download the files, or all of them as a ZIP.',
    ],
    about: [
      'MP3 plays everywhere. M4A (AAC) and OPUS sound better than MP3 at the same size, OGG uses Vorbis, and WAV and FLAC are lossless. MP3 and OGG go up to 320 kbps, M4A to 256 kbps. Use it to convert WAV to MP3 for a smaller file, M4A to MP3 for an older player, or FLAC to M4A for a phone.',
      'Sample rate can stay original or be set from 16 kHz to 48 kHz, and stereo files can be mixed to mono. You can also drop in a video to get its sound. Conversion uses ffmpeg compiled to WebAssembly. The engine, about 30 MB, downloads from this site on first use, and your files are never uploaded.',
    ],
    faq: [
      ['How do I convert WAV to MP3?', 'Choose the WAV file, keep Output format on MP3, pick a bitrate such as 192 kbps and click Convert.'],
      ['Which bitrate should I choose for MP3?', '192 kbps is the recommended default. 320 kbps gives the highest MP3 quality, and 128 kbps is fine for speech.'],
      ['Does converting to MP3 lose quality?', 'Yes, MP3, M4A, OGG and OPUS are lossy. Choose WAV or FLAC if you need a lossless copy.'],
      ['Can I convert many files at once?', 'Yes. Select several files and they are all converted to the same format, then offered as a ZIP.'],
    ],
  },
  'trim-audio': {
    title: 'Trim Audio Online: Cut MP3 and WAV Files Free',
    desc: 'Cut an audio file to the part you want, or remove a section, on a visual waveform. Add fade in and fade out. Works with MP3, WAV, M4A, FLAC. Free.',
    h1: 'Trim Audio Online',
    intro: 'OneForAll Trim Audio is a free online audio cutter that runs in your browser. You select a part of the track on a waveform, then keep it or remove it, with optional fade in and fade out. It works with MP3, WAV, M4A, OGG, FLAC and more.',
    steps: [
      'Click Choose an audio file and select the file.',
      'Drag the Start and End handles on the waveform, or type the times.',
      'Choose Keep selection or Remove selection, and set Fade in and Fade out if you like.',
      'Pick the Output format and click Trim audio.',
    ],
    about: [
      'The waveform shows where the loud and quiet parts are, and Play selection lets you check the cut before saving. Remove selection cuts a part out of the middle and joins the rest. Fades of up to 30 seconds smooth the start and end. Use it to cut a song for a video, shorten a voice memo, or clip a podcast quote.',
      'The output can keep the original format or be saved as MP3, WAV, M4A, OGG, OPUS or FLAC. Cutting happens on your device with ffmpeg running in WebAssembly, so the audio is not uploaded. To make a phone ringtone, the Ringtone Maker adds iPhone and Android formats.',
    ],
    faq: [
      ['How do I cut part of an MP3?', 'Choose the MP3, drag the handles around the part you want, keep Keep selection and click Trim audio.'],
      ['Can I remove a section from the middle?', 'Yes. Select the section and choose Remove selection. The parts before and after are joined.'],
      ['Can I add a fade out?', 'Yes. Enter a Fade out length in seconds, up to 30.'],
    ],
  },
  'audio-volume': {
    title: 'Change Audio Volume: Make MP3 Louder or Quieter',
    desc: 'Make audio louder or quieter by up to 30 dB with a limiter to prevent distortion, or normalize loudness to a LUFS target. Preview first. Free.',
    h1: 'Increase Audio Volume',
    intro: 'OneForAll Change Volume is a free tool that makes an audio file louder or quieter in your browser. Boost or cut the level by up to 30 dB with an optional limiter, or normalize the loudness to a standard LUFS target.',
    steps: [
      'Click Choose an audio file and select the file.',
      'Choose Adjust volume and move the Volume change slider, or choose Normalize loudness and a target.',
      'Press play on the player to hear the change.',
      'Pick the Output format and click Apply.',
    ],
    about: [
      'The slider shows the change in dB and as a percentage. Plus 6 dB is about twice the amplitude. The Prevent clipping option adds a limiter so boosted peaks do not distort. Normalize loudness offers Broadcast (-23), Podcast (-16), Streaming (-14) and Loud (-9) targets, measured in LUFS (EBU R128).',
      'Use it to fix a quiet voice recording, boost an MP3 for a phone speaker, or turn down a track that is too loud. The output keeps the input format or can be MP3, WAV, M4A, OGG, OPUS or FLAC. Processing uses ffmpeg in WebAssembly in your browser, so your file is not uploaded.',
    ],
    faq: [
      ['How do I make an MP3 louder?', 'Choose the file, move Volume change to a positive value such as +6 dB, keep Prevent clipping ticked and click Apply.'],
      ['Will boosting the volume distort the audio?', 'The limiter prevents clipping, but very large boosts also make background noise louder.'],
      ['What is the difference between volume and normalize?', 'Adjust volume applies a fixed change. Normalize measures the loudness and moves it to a target level, so different files sound equally loud.'],
    ],
  },
  'audio-speed': {
    title: 'Change Audio Speed: Speed Up or Slow Down Audio',
    desc: 'Speed up or slow down audio from 0.25x to 4x, keeping the original pitch or letting it change. Preview the speed first. MP3, WAV, M4A. Free.',
    h1: 'Change Audio Speed',
    intro: 'OneForAll Change Audio Speed is a free tool that speeds up or slows down an audio file in your browser. Pick a speed from 0.25x to 4x and keep the original pitch, or let the pitch rise and fall with the speed.',
    steps: [
      'Click Choose an audio file and select the file.',
      'Pick a Speed, or Custom and type a value from 0.25 to 4.',
      'Choose Keep original pitch or Change with speed (chipmunk), and listen in the player.',
      'Pick the Output format and click Change speed.',
    ],
    about: [
      'Presets are 0.5x, 0.75x, 0.9x, 1.1x, 1.25x, 1.5x and 2x. With Keep original pitch, voices sound natural at a different tempo, which is useful for speeding through a lecture or slowing down a song to learn it. Change with speed works like a tape played faster or slower.',
      'The player above the options plays at the chosen speed, so you can hear the result first. The output keeps the input format or can be MP3, WAV, M4A, OGG, OPUS or FLAC. Processing runs with ffmpeg in WebAssembly on your device.',
    ],
    faq: [
      ['How do I slow down a song without changing the pitch?', 'Pick a speed below 1x, such as 0.75x, keep Keep original pitch selected and click Change speed.'],
      ['Can I make a nightcore or sped up version?', 'Yes. Choose a speed above 1x and Change with speed (chipmunk), which raises the pitch along with the tempo.'],
      ['What speeds are supported?', 'Any speed from 0.25x to 4x.'],
    ],
  },
  'merge-audio': {
    title: 'Merge Audio Files Online: Join MP3s into One',
    desc: 'Join several audio files into one, back to back with optional silence or with crossfades. Mix MP3, WAV, M4A and other formats. Free, in your browser.',
    h1: 'Merge Audio Files',
    intro: 'OneForAll Merge Audio is a free tool that joins two or more audio files into one track in your browser. Put them in order, then join them back to back with optional silence between them, or blend each into the next with a crossfade.',
    steps: [
      'Click Choose audio files and select two or more files.',
      'Drag the files to set the order.',
      'Choose Back to back (with optional silence) or Crossfade (with a length).',
      'Pick the Output format and Bitrate, then click Merge audio.',
    ],
    about: [
      'Files can be in different formats, such as an MP3, a WAV and an M4A, and they are matched to the same sample rate and stereo layout before joining. Silence between files can be up to 30 seconds, and crossfades from 0.1 to 15 seconds. Use it to combine voice notes, build a mixtape, or join podcast segments.',
      'The merged track is saved as MP3, WAV, M4A, OGG, OPUS or FLAC. Merging is done by ffmpeg in WebAssembly in your browser, so none of the files are uploaded. For custom fade curves between tracks, use Fade In / Fade Out Audio with several files.',
    ],
    faq: [
      ['How do I combine MP3 files into one?', 'Choose the MP3 files, drag them into order, and click Merge audio.'],
      ['Can I merge files with different formats?', 'Yes. Formats can be mixed; everything is converted to one output format.'],
      ['Can I add a gap between the files?', 'Yes. With Back to back, set Silence between files in seconds.'],
    ],
  },
  'voice-recorder': {
    title: 'Online Voice Recorder: Record Audio from Your Mic',
    desc: 'Record your voice from the microphone in your browser. Pause and resume, keep several takes, and download as MP3, WAV or the original format. Free.',
    h1: 'Online Voice Recorder',
    intro: 'OneForAll Voice Recorder is a free online voice recorder that records from your microphone in your browser, with nothing to install. You can pause and resume, keep several takes, and download each one as MP3, WAV or the format your browser recorded.',
    steps: [
      'Choose your Microphone and leave Echo cancellation and Noise suppression on or off.',
      'Click Start recording and allow microphone access.',
      'Use Pause and Resume as needed, then click Stop.',
      'Play the take and download it, or click MP3 or WAV to convert it.',
    ],
    about: [
      'A level meter shows that your microphone is picking up sound. Each recording is added to a list with its length and size, so you can record several takes and keep the one you like. Record a voice memo, a podcast intro, a voice-over or a message to send.',
      'The recording is made by your browser, usually as WEBM or OGG with Opus, and stays on your device. The MP3 and WAV buttons convert it with ffmpeg in WebAssembly, which downloads once (about 30 MB) on first use. Nothing is sent to a server.',
    ],
    faq: [
      ['How do I record my voice as an MP3?', 'Record your take, then click the MP3 button under it to convert and download it.'],
      ['Are my recordings uploaded anywhere?', 'No. They are recorded and stored in your browser tab until you download them.'],
      ['Can I turn off noise suppression?', 'Yes. Untick Noise suppression and Echo cancellation before you start, for example when recording music.'],
    ],
  },
  'audio-pitch': {
    title: 'Change Pitch of Audio Online Without Changing Speed',
    desc: 'Shift the pitch of a song or voice up or down by up to 12 semitones, with fine tuning in cents, while the tempo stays the same. Free, in your browser.',
    h1: 'Change Audio Pitch',
    intro: 'OneForAll Change Pitch is a free tool that shifts the pitch of an audio file up or down without changing its speed, in your browser. Move it by whole semitones to change the key of a song, or by cents for fine tuning.',
    steps: [
      'Click Choose an audio file and select the file.',
      'Set Semitones (-12 to +12) and, if needed, Fine tune (cents).',
      'Click Preview 10 s to hear the effect on a short part.',
      'Pick the Output format and click Change pitch.',
    ],
    about: [
      'Plus 12 semitones is one octave up. The tool shows the frequency ratio and what A4 at 440 Hz becomes. Transpose a backing track to fit your voice, match a recording to a tuned instrument, or fix a song that is slightly sharp or flat with the cents slider (-100 to +100).',
      'The tempo stays the same. Shifts larger than about 5 semitones can sound artificial on voices. The output keeps the input format or can be MP3, WAV, M4A, OGG, OPUS or FLAC. Processing runs with ffmpeg in WebAssembly on your device, and the file is not uploaded.',
    ],
    faq: [
      ['How do I change the key of a song?', 'Set Semitones to the number of half steps you need, for example -2 to go down a whole step, and click Change pitch.'],
      ['Does changing pitch change the speed?', 'No. The length and tempo stay the same.'],
      ['How do I fix a song that is slightly out of tune?', 'Use Fine tune (cents) to shift it by less than a semitone.'],
    ],
  },
  'reverse-audio': {
    title: 'Reverse Audio Online: Play a Song or Voice Backwards',
    desc: 'Reverse an audio file so it plays backwards, then save it as MP3, WAV, M4A, OGG, OPUS or FLAC. Works with songs, voices and videos. Free, no upload.',
    h1: 'Reverse Audio Online',
    intro: 'OneForAll Reverse Audio is a free tool that plays a whole audio file backwards and saves the result, in your browser. It accepts MP3, WAV, M4A, OGG, FLAC and the sound from video files, and the file stays on your device.',
    steps: [
      'Click Choose an audio file and select the file.',
      'Pick the Output format, or keep Same as input.',
      'Click Reverse audio and download the reversed track.',
    ],
    about: [
      'Reverse a voice to hear hidden messages, make a reversed cymbal or reverse reverb effect for music, or create a sound for a game or video. The entire track is reversed from end to start, so the last second plays first. The pitch and length stay the same; only the direction changes.',
      'Long files, over about 20 minutes, need a lot of memory because the whole audio is held at once. The result can be saved in the same format or as MP3, WAV, M4A, OGG, OPUS or FLAC. It is processed by ffmpeg in WebAssembly in your browser.',
    ],
    faq: [
      ['How do I play a song backwards?', 'Choose the song, click Reverse audio, then play or download the result.'],
      ['Can I reverse only part of a file?', 'No. The whole track is reversed. Cut the part you want first with Trim Audio.'],
      ['Is there a length limit?', 'There is no fixed limit, but files over about 20 minutes need a lot of memory.'],
    ],
  },
  'audio-equalizer': {
    title: 'Online Audio Equalizer and Bass Booster',
    desc: 'Boost bass, treble or vocals with a 10-band equalizer and presets, hear the changes live, then save as MP3, WAV, M4A or FLAC. Free, in your browser.',
    h1: 'Audio Equalizer and Bass Boost',
    intro: 'OneForAll Equalizer and Bass Boost is a free 10-band audio equalizer that runs in your browser. Boost or cut bass, mids and treble with sliders or presets, hear the changes live while the track plays, and save the equalized file.',
    steps: [
      'Click Choose an audio file and select the file.',
      'Pick a preset such as Bass boost, or move the 10 band sliders.',
      'Press play to hear the changes live, or click Preview 10 s.',
      'Pick the Output format and click Apply equalizer.',
    ],
    about: [
      'The bands are 31, 62, 125, 250, 500 Hz and 1, 2, 4, 8 and 16 kHz, each from -12 to +12 dB. Presets include Bass boost, Bass reduce, Treble boost, Vocal / Podcast, Loudness, Rock, Pop, Electronic, Acoustic and Small speakers. Prevent clipping adds headroom and a limiter so boosts do not distort.',
      'The live preview uses the same one-octave filters as the export, so the saved file sounds like what you heard. Use it to add bass to a song for small speakers, make speech clearer, or tame harsh treble. The file is processed with ffmpeg in WebAssembly on your device.',
    ],
    faq: [
      ['How do I boost the bass in an MP3?', 'Choose the file, click the Bass boost preset, listen, then click Apply equalizer.'],
      ['Can I hear the changes before saving?', 'Yes. With the live option ticked, the player plays through the equalizer as you move the sliders.'],
      ['Will bass boost distort my audio?', 'Prevent clipping lowers the level slightly and adds a limiter, which avoids distortion in most cases.'],
    ],
  },
  'noise-reduction': {
    title: 'Remove Background Noise from Audio Online',
    desc: 'Reduce hiss, hum, fan and air conditioning noise in recordings. Auto noise detection, hum removal at 50 or 60 Hz, and a 10 second preview. Free.',
    h1: 'Remove Background Noise from Audio',
    intro: 'OneForAll Noise Reduction is a free tool that reduces steady background noise such as hiss, hum, fans and air conditioning in audio recordings, in your browser. It measures the noise level automatically and lets you preview the result before processing the whole file.',
    steps: [
      'Click Choose an audio file and select the recording.',
      'Pick a Strength (Light, Medium or Strong) and a Method.',
      'Set Remove electrical hum, Cut low rumble and Voice focus if needed.',
      'Click Preview 10 s on a noisy part, then click Reduce noise.',
    ],
    about: [
      'The tool estimates the background noise from the quietest parts of the file. Methods are Spectral (fast, good for hiss and fans), Non-local means (slower, can sound more natural on voice), or both. Hum removal targets 50 Hz or 60 Hz mains hum and its harmonics, the high-pass filter cuts rumble below 80 Hz, and Voice focus also cuts above 12 kHz.',
      'Noise reduction works on steady noise, not on background voices or music. Use it to clean up a podcast, a voice-over, a lecture or a video soundtrack. The output can keep the input format. Processing runs with ffmpeg in WebAssembly on your device, so the recording is not uploaded.',
    ],
    faq: [
      ['How do I remove hiss from a recording?', 'Choose the file, keep the Spectral method and automatic detection, try Medium strength, preview, then click Reduce noise.'],
      ['How do I remove hum from audio?', 'Set Remove electrical hum to 50 Hz in Europe and Asia or 60 Hz in the Americas.'],
      ['Can it remove background voices or music?', 'No. It is made for steady noise like hiss, hum and fans.'],
    ],
  },
  'remove-silence': {
    title: 'Remove Silence from Audio: Cut Pauses Automatically',
    desc: 'Cut silent gaps out of recordings automatically, or just trim the start and end. Set the threshold, minimum pause and padding. Free, in your browser.',
    h1: 'Remove Silence from Audio',
    intro: 'OneForAll Remove Silence is a free tool that cuts silent parts out of an audio recording automatically, in your browser. Remove every silent gap, or only the silence at the start and end, and see how much time was saved.',
    steps: [
      'Click Choose an audio file and select the recording.',
      'Choose All silent gaps or Only start and end.',
      'Set the Silence threshold, Minimum silence length and Keep padding.',
      'Click Preview 10 s to check, then click Remove silence.',
    ],
    about: [
      'Anything quieter than the threshold (from -70 to -20 dB) counts as silence. Pauses shorter than the minimum length are left alone, and the padding keeps a little silence at each cut so speech does not sound chopped. For podcasts and voice notes, -40 dB, 0.5 s and 150 ms work well. Raise the threshold for noisy recordings.',
      'After processing, the tool shows the old and new length and how much was removed. Use it to tighten a podcast, a lecture or a voice-over. The output keeps the input format or can be MP3, WAV, M4A, OGG, OPUS or FLAC, made with ffmpeg in WebAssembly on your device.',
    ],
    faq: [
      ['How do I remove long pauses from a recording?', 'Choose All silent gaps, set a minimum silence length like 0.5 s and click Remove silence.'],
      ['Why does the result still have some silence?', 'Keep padding leaves a short pause at each cut. Set it to 0 ms to remove more.'],
      ['My recording has background noise. Will it work?', 'Raise the Silence threshold, for example to -35 dB, so the noise counts as silence.'],
    ],
  },
  'vocal-remover': {
    title: 'Vocal Remover: Make Karaoke and Instrumental Tracks',
    desc: 'Remove or isolate center-panned vocals from a stereo song to make karaoke or a cappella tracks. Preview 15 seconds first. Free, runs in your browser.',
    h1: 'Vocal Remover Online',
    intro: 'OneForAll Vocal Remover is a free tool that removes or isolates the lead vocal of a stereo song in your browser. It finds sound that is the same in the left and right channels, usually the singer, and removes it for karaoke or keeps only it.',
    steps: [
      'Click Choose a song and select a stereo file.',
      'Choose Remove vocals (karaoke / instrumental) or Isolate vocals (a cappella).',
      'Adjust Detection width and Keep bass and kick drum, then click Preview 15 s.',
      'Pick the Format and click Separate.',
    ],
    about: [
      'This method needs a stereo recording with the vocal in the center, as on most studio mixes. It checks the file first and warns you if it is mono or both channels are identical. Wider detection catches more of the vocal and its reverb, but also removes more centered instruments. Keep bass and kick drum protects the low end.',
      'Centered instruments such as bass, kick, snare and solos can be affected, and vocals panned to one side are not removed. For cleaner results using AI, try the Stem Splitter. The output can be MP3, WAV, M4A, OGG or FLAC. Everything is processed in your browser, so the song is not uploaded.',
    ],
    faq: [
      ['How do I make a karaoke version of a song?', 'Choose the song, keep Remove vocals selected, preview, then click Separate.'],
      ['Why are some vocals still audible?', 'Reverb, backing vocals and voices panned to the side are not in the center. Try a wider Detection width or the AI Stem Splitter.'],
      ['Does it work on mono files?', 'No. It compares the left and right channels, so it needs a real stereo recording.'],
    ],
  },
  'audio-channels': {
    title: 'Stereo to Mono Converter: Swap or Split Audio Channels',
    desc: 'Convert stereo to mono or mono to stereo, swap left and right, split channels into two files, or fix one-sided audio. Free, in your browser.',
    h1: 'Stereo to Mono and Channel Tools',
    intro: 'OneForAll Stereo / Mono Tools is a free tool for the left and right channels of an audio file, in your browser. Convert stereo to mono or mono to stereo, swap or split the channels, copy one side to both, or mute one side.',
    steps: [
      'Click Choose an audio file and check how many channels it has.',
      'Pick an Operation, such as Stereo to Mono or Swap left and right.',
      'Pick the Output format, or keep Same as input.',
      'Click Convert channels and download the result.',
    ],
    about: [
      'Operations are Stereo to Mono (mix both channels), Mono to Stereo, Swap left and right, Split into two files (left + right), Left channel to both sides, Right channel to both sides, Mute left channel and Mute right channel. The tool detects whether the file is mono or stereo and picks a sensible option.',
      'Copying one channel to both sides fixes a recording where the voice is only in one ear, a common problem with a lavalier microphone on one input. Split saves two mono files in a ZIP. The work is done by ffmpeg in WebAssembly on your device.',
    ],
    faq: [
      ['How do I convert stereo to mono?', 'Choose the file, pick Stereo to Mono (mix both channels) and click Convert channels.'],
      ['How do I fix audio that only plays in one ear?', 'Choose Left channel to both sides or Right channel to both sides, depending on where the sound is.'],
      ['Can I save the left and right channels separately?', 'Yes. Pick Split into two files to get two mono files.'],
    ],
  },
  'ringtone-maker': {
    title: 'Ringtone Maker: Make iPhone M4R and Android Ringtones',
    desc: 'Make a ringtone from any song. Pick the part on a waveform, add fades, and save as iPhone M4R (up to 40 s) or Android MP3 or OGG. Free, in your browser.',
    h1: 'Ringtone Maker for iPhone and Android',
    intro: 'OneForAll Ringtone Maker is a free tool that turns part of a song into a phone ringtone in your browser. Pick the seconds you want on a waveform, add a fade in and out, and save it as an iPhone M4R file, an Android MP3 or OGG, or both.',
    steps: [
      'Click Choose a song and select an MP3, M4A, WAV, FLAC or video file.',
      'Drag the handles to select the part you want (30 seconds by default).',
      'Choose iPhone (.m4r), Android (.mp3), Android (.ogg) or iPhone + Android, and set the fades.',
      'Click Make ringtone and download the file.',
    ],
    about: [
      'iPhone ringtones can be at most 40 seconds, and the tool warns you if the selection is longer. The M4R file is AAC at 256 kbps, and the Android MP3 is 192 kbps. Fades from 0 to 10 seconds keep the ringtone from starting or stopping abruptly.',
      'Install instructions are included. On iPhone, connect to a Mac (Finder) or PC and drag the .m4r file onto the phone, or import it with GarageBand. On Android, copy the file to the Ringtones folder or open it from Downloads. The ringtone is made with ffmpeg in WebAssembly on your device.',
    ],
    faq: [
      ['How do I make a ringtone for iPhone?', 'Select up to 40 seconds of the song, choose iPhone (.m4r) and click Make ringtone, then add the file to your iPhone through Finder, the Apple Devices app or GarageBand.'],
      ['How long can an iPhone ringtone be?', 'Up to 40 seconds.'],
      ['Can I make ringtones for both iPhone and Android at once?', 'Yes. Choose iPhone + Android to get an M4R and an MP3 together.'],
    ],
  },
  'audio-to-video': {
    title: 'Audio to Video: Turn MP3 into MP4 with a Waveform',
    desc: 'Turn an MP3 or podcast into an MP4 video with a cover image or gradient, title text and an animated waveform. For YouTube and social media. Free.',
    h1: 'Audio to Video Converter',
    intro: 'OneForAll Audio to Video is a free tool that turns an audio file into an MP4 video in your browser. Pick a gradient, solid color or cover image as the background, add a title, and optionally show an animated waveform, frequency bars or spectrum.',
    steps: [
      'Click Choose an audio file and select the MP3, WAV, M4A or FLAC.',
      'Pick a Background (Gradient, Solid color or Image) and type a Title and Subtitle.',
      'Choose a Visualizer and the Video size.',
      'Click Create video and download the MP4.',
    ],
    about: [
      'Video sizes are 1280x720 (HD), 1920x1080 (Full HD), 1080x1080 square and 1080x1920 vertical for Stories. A cover image can be centered like album art or fill the frame. The preview shows the frame before you render. Use it to post music or a podcast episode on YouTube, or share a voice clip where only video is accepted.',
      'A still image renders very quickly. Animated visualizers draw every frame on your device, so allow about real time or longer for long tracks. The video is H.264 MP4 with AAC sound at 192 kbps, made with ffmpeg in WebAssembly, and nothing is uploaded.',
    ],
    faq: [
      ['How do I upload an MP3 to YouTube?', 'YouTube needs a video, so convert the MP3 here with a cover image or waveform, then upload the MP4.'],
      ['Why does rendering take so long?', 'Animated visualizers are drawn frame by frame. Choose the None visualizer for a still image, which renders much faster.'],
      ['Can I make a vertical video for Stories or Reels?', 'Yes. Set Video size to 1080x1920 (vertical / Stories).'],
    ],
  },
  'waveform-image': {
    title: 'Audio Waveform Image Generator: PNG and SVG',
    desc: 'Turn an audio file into a waveform image. Choose bars, mirrored or line style, colors, gradient and size, then download PNG or SVG. Free, in your browser.',
    h1: 'Audio Waveform Image Generator',
    intro: 'OneForAll Waveform Image is a free tool that draws the waveform of an audio file as an image, in your browser. Choose the style, colors and size, and download it as a PNG or a scalable SVG.',
    steps: [
      'Click Choose an audio file and select the file.',
      'Pick a Style: Bars, Mirrored, Bottom or Line.',
      'Set the width, height, bar width, gap, colors and background.',
      'Click Download PNG or Download SVG.',
    ],
    about: [
      'Images can be 50 to 8000 px wide and 20 to 4000 px high. Bars can be rounded, with a width and gap from 1 to 40 px. The color can be solid or a gradient, on a colored or transparent background. You can draw all channels, only the left or only the right, using peak or smoother RMS levels, and normalize to fill the height.',
      'Use it for podcast artwork, a music release post, a website player, or a print of a meaningful voice message. The SVG scales to any size without blur and can be edited in design apps. A live preview updates as you change the settings. The audio is decoded in your browser and never uploaded.',
    ],
    faq: [
      ['How do I make a waveform image from an MP3?', 'Choose the MP3, pick a style and colors, then click Download PNG or Download SVG.'],
      ['Can the background be transparent?', 'Yes. Tick Transparent background.'],
      ['Should I download PNG or SVG?', 'SVG scales to any size and is easy to edit in design apps. PNG works everywhere.'],
    ],
  },
  'bpm-detector': {
    title: 'BPM Detector: Find the Tempo of a Song Online',
    desc: 'Find the BPM of any song. Drop an MP3, WAV or M4A to detect the tempo automatically, or tap along to measure it. Free, runs in your browser.',
    h1: 'BPM Detector',
    intro: 'OneForAll BPM Detector is a free tool that finds the tempo of a song in beats per minute, in your browser. Drop in an audio file to detect the BPM automatically, or tap along with the beat to measure it yourself.',
    steps: [
      'Click Choose a song and select an MP3, WAV, M4A, FLAC or video file.',
      'Read the detected BPM, the confidence and the half and double time values.',
      'If the result seems off, play the song and use Tap tempo (or press Space) along with the beat.',
    ],
    about: [
      'The detector analyzes up to 2 minutes of the song, starting a little after the intro, and shows the tempo, the exact value, a confidence level and other likely candidates. Songs with a half-time feel can read as half or double the tempo, so both are shown.',
      'Tap tempo averages up to 16 taps and resets after a 2.5 second pause. Use the BPM for DJ mixing, setting a metronome, matching a workout playlist or syncing video edits to music. The song is decoded and analyzed in your browser and never uploaded.',
    ],
    faq: [
      ['How do I find the BPM of a song?', 'Choose the song file and the tempo is detected automatically.'],
      ['Why is the BPM half or double what I expected?', 'Many songs can be counted at half or double time. The tool shows both values, and Tap tempo lets you check.'],
      ['Does it analyze the whole song?', 'It analyzes up to 2 minutes, which is enough for songs with a steady tempo.'],
    ],
  },
  'tone-generator': {
    title: 'Online Tone Generator: Sine Wave, Sweep and Noise',
    desc: 'Generate sine, square, sawtooth or triangle tones at any frequency, frequency sweeps, and white, pink or brown noise. Play or save as WAV or MP3. Free.',
    h1: 'Online Tone Generator',
    intro: 'OneForAll Tone and Noise Generator is a free tool that plays and saves test tones in your browser. Generate a tone at any frequency, a sweep between two frequencies, or white, pink or brown noise, then download it as an audio file.',
    steps: [
      'Choose Tone, Sweep or Noise under Type.',
      'Set the Waveform and Frequency, the sweep range, or the Noise color.',
      'Click Play to listen, starting at a low Volume.',
      'Set the Duration, Channels and Format, then click Download audio file.',
    ],
    about: [
      'Waveforms are Sine, Square, Sawtooth and Triangle, with a frequency slider and an exact number box. Quick presets include 60 Hz hum, 100 Hz, C4, A4 440 Hz, 1 kHz, 8 kHz and 15 kHz, and the note name is shown. Sweeps can be logarithmic or linear. Use it to test speakers and headphones, check your hearing range, tune an instrument or make white noise for sleep.',
      'Files can be up to 600 seconds long, in stereo or mono, saved as WAV, MP3, FLAC or OGG at 44.1 kHz. Sound is made in your browser with the Web Audio API. High volumes and high frequencies can damage hearing and speakers, so start quietly.',
    ],
    faq: [
      ['How do I play a 440 Hz tone?', 'Choose Tone, click the A4 440 preset and click Play.'],
      ['Can I download white noise?', 'Yes. Choose Noise, pick White, Pink or Brown, set the duration and click Download audio file.'],
      ['What is a frequency sweep for?', 'A sweep moves smoothly from one frequency to another, which is useful for testing speakers and finding rattles or your hearing limit.'],
    ],
  },
  'transcribe-audio': {
    title: 'Transcribe Audio to Text Free with Whisper AI',
    desc: 'Transcribe audio or video to text with Whisper AI in your browser. About 99 languages, translation to English, and TXT, SRT or VTT downloads. Free.',
    h1: 'Speech to Text: Transcribe Audio',
    intro: 'OneForAll Speech to Text is a free transcription tool that turns speech in an audio or video file into text, using the Whisper AI model in your browser. It handles about 99 languages, can translate to English, and saves plain text or SRT and VTT subtitles.',
    steps: [
      'Click Choose audio or video and select the file.',
      'Pick a Model and the Spoken language, or leave it on Detect automatically.',
      'Choose Transcribe (same language) or Translate to English, then click Transcribe.',
      'Copy the text, or click Download .txt, .srt or .vtt.',
    ],
    about: [
      'Models are Tiny (41 MB), Base (77 MB, recommended) and Small (249 MB, most accurate but slow). For English speech, the English only option uses an English model for better accuracy. Where the browser supports WebGPU, GPU acceleration can make it faster with a larger download. The transcript appears live as it is written.',
      'The model downloads once from the Hugging Face hub and is cached by your browser, so later runs start faster. The audio itself is processed on your device and never uploaded, which matters for interviews, meetings, lectures and private voice notes. It accepts MP3, WAV, M4A, MP4, MOV, WEBM and more.',
    ],
    faq: [
      ['Is my audio uploaded for transcription?', 'No. Only the AI model is downloaded. Your audio is transcribed inside your browser.'],
      ['Does it need an internet connection?', 'Yes, to download the model the first time. After that the model is cached in your browser.'],
      ['Can I get subtitles from the transcript?', 'Yes. Download .srt or .vtt for subtitle files with timestamps.'],
      ['Which model should I choose?', 'Base is a good balance. Tiny is quicker, and Small is more accurate but slower and a bigger download.'],
    ],
  },
  'stem-splitter': {
    title: 'AI Stem Splitter: Separate Vocals, Drums and Bass',
    desc: 'Split a song into vocals, drums, bass, other and instrumental stems with the HTDemucs AI model, right in your browser. Save as WAV, FLAC or MP3.',
    h1: 'AI Stem Splitter',
    intro: 'OneForAll Stem Splitter (AI) is a free tool that separates a song into vocals, drums, bass, other instruments and an instrumental track, using the HTDemucs AI model in your browser. The song is processed on your device and never uploaded.',
    steps: [
      'Click Choose a song and select an MP3, WAV, FLAC, M4A, OGG or video file.',
      'Tick the Stems to export and pick the Output format.',
      'Choose Whole track, or First 30 seconds for a quick test.',
      'Click Split into stems, keep the tab open, and download the stems.',
    ],
    about: [
      'It uses Meta HTDemucs v4, an open model (MIT license). The model, about 174 MB, downloads from the Hugging Face hub the first time and is then kept in your browser. Separation runs on your CPU and takes roughly one to two times the length of the song, so a 3 minute song takes about 3 to 6 minutes.',
      'Use the stems to make karaoke or a cappella versions, practice along with a drumless or bassless track, remix, or sample. Stems can be saved as WAV, FLAC, MP3 320 kbps or MP3 192 kbps, one file each or as a ZIP. Stereo music gives the cleanest results.',
    ],
    faq: [
      ['How do I separate vocals from a song?', 'Choose the song, tick Vocals and Instrumental, and click Split into stems.'],
      ['How long does stem separation take?', 'About one to two times the song length on a typical computer. Try First 30 seconds to test quickly.'],
      ['Is my song uploaded?', 'No. Only the AI model is downloaded. The separation runs on your device.'],
      ['What if my device runs out of memory?', 'Try First 30 seconds or a shorter file.'],
    ],
  },
  'ai-voice': {
    title: 'AI Text to Speech: Download Natural Voice as MP3',
    desc: 'Turn text into natural speech with 28 English AI voices, then download MP3 or WAV. Adjust speed and pauses. Runs in your browser, free, no sign-up.',
    h1: 'AI Text to Speech with MP3 Download',
    intro: 'OneForAll AI Text to Speech is a free text to speech tool that turns English text into natural-sounding speech in your browser, using the Kokoro AI voice model. Choose one of 28 American or British voices and download the result as MP3 or WAV.',
    steps: [
      'Type or paste English text into the Text box.',
      'Choose a Voice and click Preview voice to hear it.',
      'Set the Speed and Pause between sentences.',
      'Click Generate speech and download the MP3 or WAV.',
    ],
    about: [
      'Voices are grouped as American English female and male and British English female and male. Speed goes from 0.5x to 2x, and the pause between sentences from 0 to 1.5 seconds. Each run takes up to 20,000 characters, and speech starts playing while the rest is still being generated. Use it for narration, video voice-overs, audiobooks of your own writing, or proofreading by ear.',
      'The Kokoro-82M model (Apache-2.0) downloads once from the Hugging Face hub: 92 MB standard or 326 MB full precision, plus about 4 MB of pronunciation data from this site. It is then cached, and your text never leaves your device. English only: other languages are mispronounced.',
    ],
    faq: [
      ['How do I convert text to speech and download it as MP3?', 'Paste your text, pick a voice, click Generate speech, then download the MP3.'],
      ['Does it support languages other than English?', 'No. The voices are English only, with American and British accents.'],
      ['Is my text sent to a server?', 'No. Only the voice model is downloaded. The speech is generated on your device.'],
      ['How much text can I convert at once?', 'Up to 20,000 characters per run. Split longer texts into parts.'],
    ],
  },
  'audio-tag-editor': {
    title: 'MP3 Tag Editor Online: Edit ID3 Tags and Cover Art',
    desc: 'Edit title, artist, album, year, track, genre, lyrics and cover art in MP3, M4A, FLAC, OGG, Opus and WAV files. Batch edit a whole album. Free.',
    h1: 'MP3 Tag Editor',
    intro: 'OneForAll MP3 Tag Editor is a free tool that views and edits the tags of music files in your browser. Change the title, artist, album, year, track number, genre, lyrics and cover art in MP3, M4A, FLAC, OGG, Opus and WAV files, one at a time or a whole album at once.',
    steps: [
      'Click Choose audio files and add one file or a whole album.',
      'Select the files to edit and type in the fields you want to change.',
      'Add, replace or remove the cover image, and use the file name tools if needed.',
      'Click Save and download the tagged files.',
    ],
    about: [
      'Fields are Title, Artist, Album, Album artist, Year, Track, Disc, Genre, Composer, Comment and Lyrics. With several files selected, a field you type in is written to all of them and other fields keep their own values. You can fill tags from file names with a pattern, number tracks in list order, and rename files from their tags.',
      'MP3 files get ID3v2.3 by default, which every player and car stereo reads, with ID3v2.4 as an option. WAV files hold fewer fields and no cover art. Only the tags are rewritten and the audio is copied bit for bit, so there is no quality loss. Files are processed in your browser.',
    ],
    faq: [
      ['How do I add album art to an MP3?', 'Choose the MP3, click Add cover, pick a JPEG or PNG and click Save.'],
      ['Can I edit tags for a whole album at once?', 'Yes. Add all the files, select them, and type the album, artist or year once for all of them.'],
      ['Does editing tags change the audio quality?', 'No. The audio is copied without re-encoding.'],
    ],
  },
  'audio-fade': {
    title: 'Fade In and Fade Out Audio Online, with Crossfades',
    desc: 'Add a fade-in and fade-out to any audio file, with 8 fade curves and a visual editor, or join several tracks with crossfades. Free, in your browser.',
    h1: 'Fade In and Fade Out Audio',
    intro: 'OneForAll Fade In / Fade Out Audio is a free tool that adds smooth fades to the start and end of an audio file, in your browser. With two or more files, it joins them in order with a crossfade between each track.',
    steps: [
      'Click Choose audio files and select one file, or several to crossfade.',
      'For one file, drag the two handles on the waveform or type the Fade in and Fade out lengths.',
      'Pick a curve for each fade, or set the Crossfade length and curve for several files.',
      'Pick the Output format and click Apply fade.',
    ],
    about: [
      'Eight curves are available: Linear, Smooth (equal power), S-curve, Steep S-curve, Fast start (logarithmic), Slow start (exponential), Quadratic and Cubic. The editor draws the volume line over the waveform, so you see the shape of each fade. With several files you can also fade in at the very start and out at the very end.',
      'Use it to end a song gently for a video, avoid clicks at the start of a clip, or build a continuous mix. The tool checks that the fades fit inside the audio. The output keeps the input format or can be MP3, WAV, M4A, OGG, OPUS or FLAC, processed on your device.',
    ],
    faq: [
      ['How do I fade out the end of a song?', 'Choose the file, set Fade out to a few seconds, pick a curve and click Apply fade.'],
      ['How do I crossfade two songs?', 'Choose both files in order, set the Crossfade length and click Apply fade.'],
      ['Which fade curve should I use?', 'Linear is a good default for single fades. Smooth (equal power) keeps the volume steady during a crossfade.'],
    ],
  },
  'audio-normalizer': {
    title: 'Normalize Audio Loudness Online: LUFS for Podcasts',
    desc: 'Normalize audio to -14, -16 or -23 LUFS or a custom target, with a true-peak ceiling, or normalize by peak. Batch files to the same loudness. Free.',
    h1: 'Normalize Audio Loudness',
    intro: 'OneForAll Normalize Audio Loudness is a free tool that brings audio files to a standard loudness level in your browser. It measures each file in LUFS and adjusts it to your target, so podcasts, songs and video soundtracks all sound equally loud.',
    steps: [
      'Click Choose audio files and select one file or a batch.',
      'Choose Loudness (LUFS) or Peak as the Method.',
      'Pick a Target loudness (-14, -16, -23 or Custom) and the true-peak ceiling.',
      'Click Normalize and download the files.',
    ],
    about: [
      'Targets are -14 LUFS for streaming, -16 LUFS for podcasts, -23 LUFS for broadcast, or a custom value from -40 to -5. A true-peak ceiling (default -1 dBTP) keeps peaks safe. If reaching the target would clip, you choose between a limiter or staying quieter. Peak mode moves the loudest sample to a set dBFS level instead.',
      'After processing, the tool measures the result again and shows the loudness before and after and the final true peak. A whole batch gets the same loudness, which is handy for an album, a podcast feed or course videos. Processing uses ffmpeg in WebAssembly on your device.',
    ],
    faq: [
      ['What LUFS should I use for a podcast?', '-16 LUFS is a common target for podcasts. Streaming music platforms often use about -14 LUFS.'],
      ['What is the difference between LUFS and peak normalization?', 'LUFS matches how loud files sound to people. Peak only sets the loudest sample, so files can still sound different.'],
      ['Can I normalize several files at once?', 'Yes. Add a batch and every file is brought to the same loudness.'],
    ],
  },
  'spectrogram': {
    title: 'Spectrogram Generator: Visualize Audio Frequencies',
    desc: 'Create a spectrogram image of any audio file. Choose linear, log or Mel scale, window size, colors and range, then download a PNG. Free, in your browser.',
    h1: 'Spectrogram Generator',
    intro: 'OneForAll Spectrogram Generator is a free tool that creates a spectrogram image of an audio file in your browser. The image shows frequency over time, with color for loudness, so you can inspect the sound in detail and download it as a PNG.',
    steps: [
      'Click Choose an audio file and select the file.',
      'Pick the Frequency scale, Window size, Window and Colours.',
      'Set the Highest frequency, the level range and the Image size.',
      'Click Create spectrogram and download the PNG.',
    ],
    about: [
      'Scales are Linear, Logarithmic and Mel; log and Mel give low notes more room, like our hearing does. Window size goes from 512 (sharp in time) to 8192 (sharp in pitch). Color maps include Magma, Viridis, Inferno, Classic and grayscale. Image sizes range from 1200x500 to 6000x1400 for long files.',
      'Use it to check whether an MP3 or FLAC was made from a low quality source (a cutoff around 16 kHz is a clue), find noise or hum, study birdsong, or look at the harmonics of an instrument. Long recordings are supported. The analysis runs in your browser and nothing is uploaded.',
    ],
    faq: [
      ['How do I check if a FLAC is really lossless?', 'Make a spectrogram. A sharp cutoff around 16 kHz or lower often means it was converted from a lossy file.'],
      ['Which frequency scale should I use?', 'Logarithmic or Mel for music and speech. Linear shows high frequencies in more detail.'],
      ['What does the window size change?', 'Small windows show timing more sharply, large windows show pitch more sharply.'],
    ],
  },
  'metronome': {
    title: 'Online Metronome with Tap Tempo and Time Signatures',
    desc: 'A free online metronome from 20 to 300 BPM with tap tempo, time signatures, accents, subdivisions, four sounds and a tempo trainer. Works in your browser.',
    h1: 'Online Metronome',
    intro: 'OneForAll Metronome is a free online metronome that runs in your browser. Set any tempo from 20 to 300 BPM, choose a time signature, accent or mute beats, add subdivisions, and let the tempo trainer speed you up as you practice.',
    steps: [
      'Set the Tempo with the slider or the number box, or click Tap tempo.',
      'Choose the Time signature, Subdivision and Sound.',
      'Click a beat circle to make it accented, normal or silent.',
      'Click Start, or press Space to start and stop.',
    ],
    about: [
      'Time signatures are 2/4, 3/4, 4/4, 5/4, 6/8, 7/8, 9/8, 12/8 and 1/4. Subdivisions can be eighths, triplets or sixteenths. Sounds are Beep, Woodblock, Click and Cowbell, and the tempo name from Grave to Prestissimo is shown. Press T to tap the tempo.',
      'The tempo trainer adds a set number of BPM every few bars until it reaches the tempo you choose, which helps you build speed on a hard passage. Clicks are scheduled with the Web Audio API for steady timing. Use it for guitar, piano, drums, singing or dance practice.',
    ],
    faq: [
      ['What tempos does the metronome support?', 'Any tempo from 20 to 300 BPM.'],
      ['Can I accent the first beat?', 'Yes. Click a beat circle to switch it between accented, normal and silent.'],
      ['How does the tempo trainer work?', 'Tick Tempo trainer and set how many BPM to add, every how many bars, and the tempo to stop at.'],
    ],
  },
  'instrument-tuner': {
    title: 'Online Guitar Tuner and Instrument Tuner with Mic',
    desc: 'Tune a guitar, bass, ukulele, violin, cello or any instrument with your microphone. Chromatic mode, alternate tunings and reference tones. Free.',
    h1: 'Online Instrument Tuner',
    intro: 'OneForAll Instrument Tuner is a free online tuner that listens through your microphone in your browser. It shows the note you play and how many cents sharp or flat it is, for guitar, bass, ukulele, violin, cello and other instruments, or any note in chromatic mode.',
    steps: [
      'Pick your Instrument, or Chromatic (any note).',
      'Click Start tuner and allow microphone access.',
      'Play one string at a time and tune until the needle is centered at 0.',
      'Click a string to lock onto it and hear its reference tone.',
    ],
    about: [
      'Tunings include guitar standard, drop D, DADGAD, half step down and open G, 7-string guitar, 4 and 5-string bass, ukulele (GCEA), baritone ukulele, violin, viola, cello, double bass, mandolin and 5-string banjo. The tuner finds the nearest string by itself, and the needle runs from 50 cents flat to 50 cents sharp.',
      'The reference pitch A4 can be set from 415 to 466 Hz: 440 Hz is standard, orchestras often use 442 and baroque pitch is 415. The sound is analyzed on your device and is never recorded or sent anywhere. The page needs microphone permission to work.',
    ],
    faq: [
      ['How do I tune my guitar with this tuner?', 'Choose Guitar (standard), click Start tuner, play each string and turn the peg until the needle sits at 0.'],
      ['Can I tune to drop D or other tunings?', 'Yes. Pick Guitar (drop D), DADGAD, half step down or open G from the Instrument list.'],
      ['Is my microphone audio recorded?', 'No. It is only analyzed live in your browser.'],
    ],
  },
  'voice-changer': {
    title: 'Online Voice Changer: Deep, Chipmunk, Robot and More',
    desc: 'Change a voice to deep, chipmunk, robot, telephone, echo, alien and more. Record with your mic or upload a file, preview, and save as MP3 or WAV. Free.',
    h1: 'Online Voice Changer',
    intro: 'OneForAll Voice Changer is a free tool that applies voice effects to a recording in your browser. Record your voice or upload a file, pick an effect such as deep, chipmunk, robot, telephone or echo, and save the changed voice as an audio file.',
    steps: [
      'Click Record your voice, or choose a voice recording (MP3, WAV, M4A, OGG or video).',
      'Pick a Voice effect, and adjust Pitch, Voice character and Effect strength.',
      'Click Preview 8 seconds to hear it.',
      'Choose MP3, WAV, M4A or OGG under Save as and click Change voice.',
    ],
    about: [
      'Effects are Deep, Chipmunk, Robot, Telephone, Old radio, Echo, Cave / reverb, Whisper, Alien, Megaphone, Reverse, Giant and Child, or a custom setting. Pitch moves the voice up or down by up to 12 semitones without changing its length, and Voice character (formant) changes the mouth shape for a cartoon or giant sound.',
      'Recordings can be up to 20 minutes long. You can preview 8 seconds before processing the whole file. Use it for fun messages, game characters, video narration, or to hide your real voice. The result is saved as MP3, WAV, M4A or OGG. The audio is processed on your device and never uploaded.',
    ],
    faq: [
      ['How do I make my voice deeper?', 'Load or record your voice, pick the Deep or Giant effect, preview it and click Change voice.'],
      ['Can I record directly in the browser?', 'Yes. Click Record your voice and allow microphone access.'],
      ['Is there a length limit?', 'Yes, up to 20 minutes per recording. Trim longer files first.'],
    ],
  },
  'mic-camera-test': {
    title: 'Mic and Camera Test: Check Webcam and Speakers Online',
    desc: 'Test your microphone, webcam and speakers before a call. See the mic level, record 5 seconds and play it back, check the camera and left/right sound.',
    h1: 'Microphone and Camera Test',
    intro: 'OneForAll Mic and Camera Test is a free tool that checks your microphone, webcam and speakers in your browser before a video call or recording. It shows your mic level, plays back a short test recording, previews your camera, and plays left and right test sounds.',
    steps: [
      'Click Start microphone test, speak, and watch the level meter.',
      'Click Record 5 seconds and play back to hear how you sound.',
      'Click Start camera test, choose the device and resolution, and check the picture.',
      'Click Left, Right and Both to test your speakers or headphones.',
    ],
    about: [
      'The microphone test shows the input level in dB and tells you if the sound is too loud and clipping or very quiet, which can mean it is muted. You can pick between several microphones and cameras, and request 640x480, 720p, 1080p or 4K from the camera. Save snapshot downloads a PNG of the camera picture.',
      'Use it before a Zoom, Teams or Meet call, a job interview, an online class or a stream. Nothing is recorded or uploaded: the picture and sound stay inside the browser tab. If you blocked access by mistake, click the icon at the left of the address bar to allow it.',
    ],
    faq: [
      ['How do I test my microphone online?', 'Click Start microphone test, allow access, and speak. The level meter moves when the mic hears you.'],
      ['How do I check if my webcam works?', 'Click Start camera test and allow access. Your camera picture appears if it is working.'],
      ['Is the camera or mic test recorded?', 'No. Everything stays in your browser tab and nothing is uploaded.'],
    ],
  },
};
