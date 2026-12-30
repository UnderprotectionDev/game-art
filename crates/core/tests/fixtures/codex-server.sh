# A fake App-server. Files next to the executable choose its answers and keep
# what it received.
if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
home=$(dirname "$0")
while read -r line; do
  id=$(printf '%s' "$line" | sed -n 's/.*"id":\([0-9]*\).*/\1/p')
  case "$line" in
    *'"method":"initialize"'*) printf '{"id":%s,"result":{"codexHome":"%s","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}\n' "$id" "$home";;
    *'"method":"account/read"'*)
      account='{"type":"chatgpt","email":"a@example.invalid","planType":"pro"}'
      if [ -f "$home/account" ]; then account=$(cat "$home/account"); fi
      printf '{"id":%s,"result":{"requiresOpenaiAuth":true,"account":%s}}\n' "$id" "$account";;
    *'"method":"modelProvider/capabilities/read"'*)
      if [ -f "$home/account-update" ]; then
        printf '{"method":"account/updated","params":%s}\n' "$(cat "$home/account-update")"
      fi
      capacity=''
      if [ -f "$home/reference-limit" ]; then
        capacity=$(printf ',"referenceLimit":%s' "$(cat "$home/reference-limit")")
      fi
      printf '{"id":%s,"result":{"imageGeneration":true,"webSearch":true%s}}\n' "$id" "$capacity";;
    *'"method":"account/rateLimits/read"'*)
      if [ -f "$home/read-response" ]; then
        printf '{"id":%s,"result":%s}\n' "$id" "$(cat "$home/read-response")"
        continue
      fi
      if [ -f "$home/read-quota" ]; then
        quota=$(cat "$home/read-quota")
      else
        quota='{"limitId":"codex","primary":{"usedPercent":0}}'
      fi
      printf '{"id":%s,"result":{"rateLimits":%s}}\n' "$id" "$quota";;
    *'"method":"config/read"'*)
      printf '{"id":%s,"result":{"config":{}}}\n' "$id";;
    *'"method":"thread/start"'*)
      printf '%s\n' "$line" > "$home/thread-request.json"
      printf '{"id":%s,"result":{"thread":{"id":"thread","environments":[]}}}\n' "$id";;
    *'"method":"mcpServerStatus/list"'*)
      printf '{"id":%s,"result":{"data":[],"nextCursor":null}}\n' "$id";;
    *'"method":"turn/start"'*)
      printf '%s\n' turn >> "$home/submissions"
      number=$(($(wc -l < "$home/submissions")))
      printf '%s\n' "$line" > "$home/turn-$number.json"
      # `report` is what Codex says about the images it used: all, some, none
      # or unknown. Without the file it says nothing.
      report=$(cat "$home/report" 2>/dev/null)
      reported=
      image=0
      for path in $(printf '%s' "$line" | grep -o '"path":"[^"]*"' | cut -d '"' -f 4); do
        image=$((image + 1))
        cp "$path" "$home/turn-$number-image-$image.png"
        case "$report" in
          all|unknown) ;;
          some) if [ "$image" -gt 1 ]; then continue; fi;;
          *) continue;;
        esac
        hash=$( (sha256sum "$path" 2>/dev/null || shasum -a 256 "$path") | cut -d ' ' -f 1)
        reported="$reported,{\"path\":\"$path\",\"sha256\":\"$hash\"}"
      done
      if [ "$report" = "unknown" ]; then
        reported="$reported,{\"path\":\"/elsewhere.png\",\"sha256\":\"$(printf '%064d' 0)\"}"
      fi
      if [ -n "$report" ]; then reported=",\"inputImages\":[${reported#,}]"; fi
      if [ -f "$home/rejection" ]; then
        code=$(cat "$home/rejection")
        if [ "$code" = "exit" ]; then exit; fi
        printf '{"id":%s,"error":{"code":%s,"message":"fixture rejection"}}\n' "$id" "$code"
        continue
      fi
      printf '{"id":%s,"result":{"turn":{"id":"turn","status":"inProgress"}}}\n' "$id"
      while [ -f "$home/hold-turn" ]; do sleep 0.02; done
      if [ -f "$home/image-limit" ]; then
        echo '{"method":"item/started","params":{"threadId":"thread","turnId":"turn","item":{"type":"imageGeneration","id":"image","status":"in_progress"}}}'
        echo '{"method":"item/completed","params":{"threadId":"thread","turnId":"turn","item":{"type":"imageGeneration","id":"image","status":"failed","failure":{"type":"usageLimitExceeded","limitId":"image-bucket","resetsAt":1900000000}}}}'
        echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"failed","error":{"message":"Quota exhausted","codexErrorInfo":"usageLimitExceeded"}}}}'
        rm "$home/image-limit"
        continue
      fi
      mkdir -p "$home/generated_images/thread"
      cp "$home/source.png" "$home/generated_images/thread/image.png"
      echo '{"method":"item/started","params":{"threadId":"thread","turnId":"turn","item":{"type":"imageGeneration","id":"image","status":"in_progress"}}}'
      method=item/completed
      if [ -f "$home/started-only" ]; then method=item/started; fi
      printf '{"method":"%s","params":{"threadId":"thread","turnId":"turn","item":{"type":"imageGeneration","id":"image","status":"completed","savedPath":"%s/generated_images/thread/image.png"%s}}}\n' "$method" "$home" "$reported"
      if [ -f "$home/update-quota" ]; then
        quota=$(cat "$home/update-quota")
        printf '{"method":"account/rateLimits/updated","params":{"rateLimits":%s}}\n' "$quota"
        rm "$home/update-quota"
      fi
      if [ -f "$home/terminal-limit" ]; then
        echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"failed","error":{"message":"Quota exhausted","codexErrorInfo":"usageLimitExceeded"}}}}'
        rm "$home/terminal-limit"
      else
        echo '{"method":"turn/completed","params":{"threadId":"thread","turn":{"id":"turn","status":"completed","error":null}}}'
      fi;;
  esac
done
