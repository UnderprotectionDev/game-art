if [ "$1" = "--version" ]; then echo 'codex-cli 0.174.0'; exit; fi
home=${0%/*}
turn_started=
while read -r line; do
    printf '%s\n' "$line" >> "$home/requests"
    case "$line" in
        *'"method":"initialize"'*) printf '{"id":1,"result":{"codexHome":"%s","platformFamily":"unix","platformOs":"macos","userAgent":"fixture"}}\n' "$home" ;;
        *'"method":"account/read"'*) echo '{"id":2,"result":{"requiresOpenaiAuth":true,"account":{"type":"chatgpt","email":null,"planType":"pro"}}}' ;;
        *'"method":"modelProvider/capabilities/read"'*) echo '{"id":3,"result":{"imageGeneration":true,"webSearch":true}}' ;;
        *'"method":"account/rateLimits/read"'*) echo '{"id":4,"result":{}}' ;;
        *'"method":"config/read"'*) echo '{"id":4,"result":{"config":{}}}' ;;
        *'"method":"thread/start"'*) echo '{"id":5,"result":{"thread":{"id":"thread","environments":[]}}}' ;;
        *'"method":"mcpServerStatus/list"'*) echo '{"id":6,"result":{"data":[],"nextCursor":null}}' ;;
        *'"method":"turn/start"'*)
            turn_started=yes
            echo "$$" > "$home/pid"
            echo '{"id":7,"result":{"turn":{"id":"turn","status":"inProgress"}}}'
            if [ -f "$home/generated_images/thread/image.png" ]; then
                while [ ! -f "$home/emit-image" ]; do
                    [ -d "$home" ] || exit
                    sleep 0.01
                done
                echo '{"method":"item/started","params":{"threadId":"thread","turnId":"turn","item":{"id":"image","type":"imageGeneration","status":"in_progress"}}}'
                printf '{"method":"item/completed","params":{"threadId":"thread","turnId":"turn","item":{"id":"image","type":"imageGeneration","status":"completed","savedPath":"%s/generated_images/thread/image.png"}}}\n' "$home"
            fi
            ;;
    esac
done
[ "$turn_started" = yes ] || exit
: > "$home/eof"
while [ -d "$home" ]; do sleep 0.01; done
