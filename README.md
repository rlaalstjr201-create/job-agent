# job-agent

**내 컴퓨터에서 돌리는 개인용 공고 추천 도구입니다.** AI 채팅창에 이력서나 포트폴리오를 붙이면, 여러 채용 사이트를 돌며 나에게 맞는 공고를 골라 이유와 걸리는 점을 알려 줍니다.

## 설치

[Node.js](https://nodejs.org) 20 이상이 필요합니다. 추가 패키지는 없습니다.

**Claude Code** (한 번만, 터미널에서. Git도 필요합니다)

```
claude plugin install job-agent --marketplace rlaalstjr201-create/job-agent
```

**Codex, Antigravity 등**

채팅창에 이렇게 말합니다.

> https://github.com/rlaalstjr201-create/job-agent 의 skills/job-agent 폴더를 내 사용자 스킬 폴더에 설치해 줘

사용자 스킬 폴더는 Codex가 `~/.agents/skills`, Antigravity가 `~/.gemini/config/skills`입니다. 두 도구는 공식 문서로 위치만 확인했고, 아직 돌려 보지 않았습니다.

## 쓰기

새 채팅을 열고 이력서나 포트폴리오를 붙인 뒤 말합니다.

> 나한테 맞는 공고 찾아줘

- 공고를 모으는 동안 희망 연봉, 지역, 고용 형태, 피하고 싶은 것을 한 번 물어봅니다. 비워도 됩니다.
- 결과는 채팅창에 링크가 걸린 표로 나옵니다. "카드로 보여 줘"라고 하면 카드 화면도 만듭니다.
- 다음부터는 "새 공고 있어?"라고만 하면 이미 추천한 것은 빼고 보여 줍니다.
- "연봉 4천 이상만", "이런 회사는 빼줘"처럼 말로 고칩니다.

## 어디를 보나

| 방법 | 사이트 |
|---|---|
| 스크립트 | 사람인, 잡코리아, 링커리어, 랠릿, 그룹바이, 그리팅(회사를 적어 둔 곳만), 캐치 |
| 내 브라우저 | 원티드, 리멤버, 잡플래닛, 로켓펀치, 인크루트, 점핏, 나인하이어, 고용24 |

"내 브라우저" 쪽은 스크립트가 막히거나 화면으로만 볼 수 있는 곳이라, AI 도구가 브라우저를 다룰 수 있어야 합니다(예: Claude in Chrome). 공고 상세까지 읽어 본 곳은 원티드뿐이고, 나머지는 목록이나 첫 화면까지 확인했습니다. 사이트별 상태는 [docs/SITES.md](docs/SITES.md)에 있습니다.

## 어떻게 고르나

1. 공고마다 경력, 고용 형태, 급여, 직무, 영어·운전·자격증 요구 같은 **사실 라벨**과 근거 문장을 붙입니다.
2. 내 조건과 견줘 안 맞는다고 적힌 공고를 뺍니다. 안 적힌 조건은 빼지 않고 "확인할 점"으로 남깁니다.
3. 남은 공고는 AI가 원문을 읽고 이력서와 비교해 고릅니다.

라벨은 규칙으로 붙여서 틀릴 수 있습니다. 지원 전에는 원문을 확인하세요. 지원서는 직접 냅니다.

## 개인정보와 예의

- 프로필과 모은 공고는 내 컴퓨터의 `job-agent-data` 폴더에 저장됩니다. 지우려면 이 폴더를 지우면 됩니다.
- 채용 사이트에는 "B2B 영업" 같은 검색어만 보냅니다. 붙인 이력서는 쓰고 있는 AI 도구의 회사로 전송됩니다. 카드 화면을 아티팩트로 만들면 그 내용은 내 Claude 계정에 비공개로 올라갑니다.
- 스크립트는 robots.txt를 따르고, 한 사이트에 하나씩 1초 이상 간격으로 요청합니다. 거절당하면 그날은 멈춥니다.
- 공고의 저작권은 각 회사와 사이트에 있습니다. 모은 공고를 다시 배포하지 마세요.

## 직접 명령하기

```
node skills/job-agent/job-agent.mjs collect --source rallit --limit 10
node skills/job-agent/job-agent.mjs match
node skills/job-agent/job-agent.mjs report
node --test
```

그리팅에서 볼 회사는 [config.example.json](skills/job-agent/config.example.json)을 `job-agent-data/config.json`으로 복사해 `greeting`에 적습니다. `https://회사.career.greetinghr.com`의 `회사` 부분입니다.
