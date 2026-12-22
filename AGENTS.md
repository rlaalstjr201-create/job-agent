# job-agent

사용자가 이력서를 붙이거나 공고를 찾아 달라고 하면 [skills/job-agent/SKILL.md](skills/job-agent/SKILL.md)를 읽고 따른다. 아래는 이 저장소를 고칠 때의 규칙이다.

- `skills/job-agent/` 폴더 하나로 돌아가야 한다. 다른 AI 도구는 이 폴더만 복사해 쓴다.
- 공개 저장소다. 프로필과 모은 공고는 저장소 밖 `~/job-agent-data`에 있다. 시험에는 지어낸 회사와 문장을 쓴다.
- 모든 HTTP 요청은 `src/http.mjs`를 거친다. 간격, robots.txt, 거절 시 중단이 거기 있다.
- 라벨(`src/labels.mjs`)은 공고의 사실만, 사람과의 비교는 `src/match.mjs`에서만 한다.
- 틀린 라벨을 고칠 때는 그 사례를 시험에 먼저 넣는다. 확인은 `node --test`, 모아 둔 공고에 다시 붙이기는 `node skills/job-agent/job-agent.mjs label`.
- 사이트별 상태는 [docs/SITES.md](docs/SITES.md).
