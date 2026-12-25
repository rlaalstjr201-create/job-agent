<h1 align="center">job-agent</h1>

<p align="center">
  <strong>이력서를 붙이면, 채용 사이트를 돌며 나에게 맞는 공고를 골라 줍니다.</strong><br>
  AI 채팅창에서 쓰는 개인용 공고 추천 도구
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 라이선스"></a>
  <img src="https://img.shields.io/badge/node-20%2B-339933" alt="Node.js 20 이상">
  <img src="https://img.shields.io/badge/dependencies-0-lightgrey" alt="추가 패키지 없음">
</p>

<p align="center">
  <a href="#설치">설치</a> · <a href="#쓰는-법">쓰는 법</a> · <a href="#보는-사이트">보는 사이트</a> · <a href="#고르는-방법">고르는 방법</a> · <a href="#개인정보">개인정보</a> · <a href="#자주-묻는-질문">자주 묻는 질문</a>
</p>

사이트마다 검색어를 넣고, 열어 보고, "경력 3년 이상"을 발견하고 닫는 일을 대신 시키려고 만들었습니다. 공고를 모아 자격이 안 되는 것을 빼고, 남은 공고의 원문을 이력서와 견줘 **맞는 점과 걸리는 점**을 함께 알려 줍니다.

## 이렇게 나옵니다

> **나:** (이력서 파일) 나한테 맞는 공고 찾아줘

| 마감 | 회사 | 공고 | 맞는 점 | 걸리는 점 |
|---|---|---|---|---|
| 1/3 | 가나소프트 (45명) | [B2B 영업 신입](#이렇게-나옵니다) | 제안서로 협찬을 따낸 경험이 주요 업무와 맞음 | 급여 표시 없음 |
| 상시 | 다라랩스 (60명) | [서비스기획 인턴, 전환형](#이렇게-나옵니다) | 고객 인터뷰와 기획서 작성 경험을 우대 | 6개월 뒤 평가로 전환 |

<sub>형식을 보여 주는 예시이고, 회사와 공고는 지어낸 것입니다.</sub>

> **나:** 연봉 4천 이상만 보여줘. 영업은 빼고.

말로 고치면 조건을 바꿔 다시 골라 줍니다. 다음에 "새 공고 있어?"라고 하면 이미 추천했거나 읽고 넘긴 공고는 빼고 보여 줍니다.

## 설치

[Node.js](https://nodejs.org) 20 이상과 [Git](https://git-scm.com)이 필요합니다.

### Claude Code

터미널에서 한 번만 실행합니다.

```bash
claude plugin install job-agent --marketplace rlaalstjr201-create/job-agent
```

### Codex, Antigravity

채팅창에 이렇게 말합니다.

```text
https://github.com/rlaalstjr201-create/job-agent 의 skills/job-agent 폴더를 내 사용자 스킬 폴더에 설치해 줘
```

스킬 폴더는 Codex가 `~/.agents/skills`, Antigravity가 `~/.gemini/config/skills`입니다. 공식 문서로 위치만 확인했고 **아직 돌려 보지 않았습니다.** 써 보셨다면 [이슈](https://github.com/rlaalstjr201-create/job-agent/issues)로 알려 주세요.

## 쓰는 법

1. 새 채팅을 열고 이력서나 포트폴리오를 붙입니다. 파일이 없으면 해 본 일과 찾는 일을 한두 줄로 적어도 됩니다.
2. "나한테 맞는 공고 찾아줘"라고 합니다.
3. 공고를 모으는 동안 최저 연봉, 지역, 고용 형태, 피하고 싶은 것을 한 번 묻습니다. **비워도 됩니다.**

| 하고 싶은 것 | 이렇게 말하기 |
|---|---|
| 새 공고만 보기 | "새 공고 있어?" |
| 조건 바꾸기 | "서울만", "연봉 4천 이상만" |
| 지원한 것 적기 | "여기 마케팅 인턴 지원했어", "거기 떨어졌어" |
| 안 나온 이유 묻기 | "왜 이 공고는 안 나왔어?" |
| 공고 하나 확인하기 | 공고 링크를 붙이고 "나랑 맞아?" |
| 카드 화면으로 보기 | "카드로 보여줘" |

## 보는 사이트

| 방법 | 사이트 |
|---|---|
| 자동으로 모음 | 사람인, 잡코리아, 링커리어, 랠릿, 그룹바이, 캐치, 그리팅(회사를 적어 둔 곳만) |
| 내 브라우저로 읽음 | 원티드, 리멤버, 잡플래닛, 로켓펀치, 인크루트, 점핏, 나인하이어, 고용24 |

아래 줄의 사이트는 자동 수집을 막거나 화면으로만 볼 수 있습니다. 그래서 [Claude in Chrome](https://claude.com/chrome)처럼 AI가 브라우저를 다룰 수 있을 때만 봅니다. 못 본 사이트는 결과에 적어 줍니다.

사이트마다 상태가 다릅니다. 캐치는 몇 건 만에 막힌 적이 있고, 브라우저 쪽에서 공고 상세까지 읽어 본 곳은 원티드뿐입니다. 자세한 상태는 [사이트별 상태](docs/SITES.md)에 있습니다.

## 고르는 방법

```text
이력서 → 조건 정리 → 공고 모으기 → 사실 라벨 → 안 되는 공고 빼기 → AI가 원문 비교 → 마감 재확인 → 추천
```

- **사실 라벨:** 경력, 고용 형태, 급여, 영어·운전·코딩·자격증 요구를 근거 문장과 함께 붙입니다.
- **안 되는 공고 빼기:** 내 조건과 안 맞는다고 적힌 공고만 뺍니다. 안 적힌 조건은 빼지 않고 "걸리는 점"으로 보여 줍니다.
- **원문 비교:** 남은 공고는 AI가 원문을 읽고 이력서와 견줘 고릅니다. 틀린 라벨은 원문 문장을 근거로 고치고, 넘긴 이유도 남깁니다. 한 번 읽은 공고는 글이나 내 조건이 바뀔 때만 다시 읽습니다.
- **지원 이력:** 지원한 공고만 뺍니다. 같은 회사의 다른 직무는 "전에 지원한 회사"라고 알려 주며 계속 보여 줍니다.
- **마감 재확인:** 추천하기 직전에 공고를 다시 엽니다. 그룹바이처럼 조기 마감 표시가 없는 곳은 페이지가 열려 있는지까지만 알 수 있습니다.

라벨과 AI의 판단은 틀릴 수 있습니다. 지원 전에는 꼭 원문을 확인하세요.

## 개인정보

- 프로필, 지원 이력, 모은 공고는 내 컴퓨터의 `job-agent-data` 폴더에만 저장합니다. 이 도구가 쓰는 서버는 없습니다.
- 채용 사이트에는 "B2B 영업" 같은 검색어만 보냅니다. 이름과 연락처는 프로필에도 넣지 않습니다.
- 붙인 이력서는 쓰고 있는 AI 도구의 회사(예: Anthropic)로 전송됩니다.
- 카드 화면을 Claude 아티팩트로 만들면 그 내용이 내 계정에 비공개로 올라갑니다.

## 자주 묻는 질문

<details>
<summary><strong>돈이 드나요?</strong></summary>

도구는 무료입니다. 공고를 읽고 고르는 데 쓰는 AI 도구의 사용량은 듭니다.
</details>

<details>
<summary><strong>지원까지 해 주나요?</strong></summary>

아니요. 찾고 고르는 데까지만 합니다. 지원서는 직접 냅니다.
</details>

<details>
<summary><strong>사이트에 무리를 주지 않나요?</strong></summary>

robots.txt를 따르고, 한 사이트에 하나씩 1초 이상 간격으로 요청합니다. 거절당하면 그날은 멈추고 우회하지 않습니다. 모은 공고의 저작권은 각 회사와 사이트에 있으니 다시 배포하지 마세요.
</details>

<details>
<summary><strong>그리팅으로 뽑는 회사를 추가하려면?</strong></summary>

[config.example.json](skills/job-agent/config.example.json)을 `job-agent-data/config.json`으로 복사하고 `greeting`에 회사를 적습니다. `https://회사.career.greetinghr.com`의 `회사` 부분입니다.
</details>

<details>
<summary><strong>업데이트하거나 지우려면?</strong></summary>

```bash
claude plugin update job-agent@job-agent
claude plugin uninstall job-agent@job-agent
```

모은 자료까지 지우려면 `job-agent-data` 폴더를 지웁니다.
</details>

## 고치고 싶다면

공고가 잘못 걸러졌거나 사이트가 안 읽히면 [이슈](https://github.com/rlaalstjr201-create/job-agent/issues)에 공고 링크와 함께 남겨 주세요. 이력서나 개인정보는 올리지 마세요.

```bash
git clone https://github.com/rlaalstjr201-create/job-agent
cd job-agent
node --test
node skills/job-agent/job-agent.mjs collect --source rallit --limit 10
```

코드를 고칠 때의 규칙은 [AGENTS.md](AGENTS.md)에 있습니다.

## 라이선스

[MIT](LICENSE)
