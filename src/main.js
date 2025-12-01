import './style.css'

// LaTeX 렌더링 헬퍼 함수
function renderLatex(latexString) {
  // KaTeX가 로드되어 있으면 직접 렌더링, 없으면 플레이스홀더 반환
  if (typeof katex !== 'undefined') {
    try {
      return katex.renderToString(latexString, {
        throwOnError: false,
        displayMode: false
      })
    } catch (e) {
      console.warn('LaTeX 렌더링 오류:', e)
      return `<span class="math-inline">\\(${latexString}\\)</span>`
    }
  }
  // KaTeX가 아직 로드되지 않았으면 플레이스홀더 (자동 렌더링으로 처리)
  return `<span class="math-inline">\\(${latexString}\\)</span>`
}

// 방정식 문자열을 LaTeX 형식으로 변환하는 함수
function equationToLatex(equation) {
  if (!equation) return ''
  
  // 방정식을 LaTeX 형식으로 변환
  // 예: "x + y = 15" -> "x + y = 15"
  // 예: "800x + 1200y = 15200" -> "800x + 1200y = 15200"
  // 예: "x = 15 - y" -> "x = 15 - y"
  
  // 공백 제거 후 LaTeX 수식으로 변환
  let latex = equation.trim()
  
  // 곱셈 표현 정리 (예: 800x -> 800x는 그대로 유지)
  // LaTeX에서는 숫자와 변수가 붙어있어도 자동으로 곱셈으로 인식
  
  return latex
}

// 방정식을 HTML에 LaTeX로 렌더링
function renderEquation(equation) {
  if (!equation) return ''
  const latex = equationToLatex(equation)
  return renderLatex(latex)
}

// 미지수를 LaTeX 수식으로 변환하는 함수
function formatVariable(variableName, letter) {
  return renderLatex(`${letter}`)
}

// 미지수 할당을 LaTeX로 표시 (예: "사과의 개수 = x")
function formatVariableAssignment(variableName, letter) {
  return `${variableName} = ${renderLatex(letter)}`
}

// 방정식 해를 LaTeX로 표시 (예: "x = 7")
function formatSolution(letter, value, unit = '') {
  return renderLatex(`${letter} = ${value}${unit ? `\\text{${unit}}` : ''}`)
}

// 텍스트 내 수학 표현을 LaTeX로 변환하는 함수
function convertMathInText(text) {
  if (!text) return text
  
  // HTML 태그가 이미 포함되어 있으면 그대로 반환
  if (text.includes('<span class="math-inline">')) {
    return text
  }
  
  let result = text
  
  // 단계별로 변환하여 중복 변환 방지
  // 1단계: 방정식 전체 변환 (가장 긴 패턴부터)
  const equationPatterns = [
    /\d+[xy]\s*[+\-]\s*\d+[xy]\s*=\s*\d+/g,  // "800x + 1200y = 15200"
    /[xy]\s*[+\-]\s*[xy]\s*=\s*\d+/g,         // "x + y = 15"
    /[xy]\s*=\s*\d+\s*[+\-]\s*[xy]/g,         // "x = 15 - y"
    /[xy]\s*=\s*[xy]\s*[+\-]\s*\d+/g,         // "x = y + 5"
    /[xy]\s*=\s*\d+/g                          // "y = 8"
  ]
  
  equationPatterns.forEach(pattern => {
    result = result.replace(pattern, (match) => {
      const cleaned = match.replace(/\s+/g, '').replace(/\*/g, '')
      return `<span class="math-inline">${renderLatex(cleaned)}</span>`
    })
  })
  
  // 2단계: 계수가 있는 변수 (곱셈 기호 포함)
  result = result.replace(/(\d+)\s*\*\s*([xy])/g, (match, coeff, variable) => {
    if (!match.includes('<span')) {
      return `<span class="math-inline">${renderLatex(coeff + variable)}</span>`
    }
    return match
  })
  
  // 3단계: 계수가 있는 변수 (곱셈 기호 없음)
  result = result.replace(/\b(\d+)([xy])\b/g, (match, coeff, variable) => {
    if (!match.includes('<span')) {
      return `<span class="math-inline">${renderLatex(coeff + variable)}</span>`
    }
    return match
  })
  
  // 4단계: 단순 변수 (한글 조사와 함께)
  result = result.replace(/\b([xy])([개를로가이을와과에의])/g, (match, variable, particle) => {
    if (!match.includes('<span')) {
      return `<span class="math-inline">${renderLatex(variable)}</span>${particle}`
    }
    return match
  })
  
  return result
}

// OpenAI API 설정
const OPENAI_API_KEY = import.meta.env.VITE_OPENAI_API_KEY
const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions'

// OpenAI API 호출 함수
async function callOpenAI(prompt, systemPrompt = '') {
  if (!OPENAI_API_KEY || OPENAI_API_KEY === 'your_openai_api_key_here') {
    console.warn('OpenAI API 키가 설정되지 않았습니다. .env 파일에 VITE_OPENAI_API_KEY를 설정해주세요.')
    return null
  }

  try {
    const response = await fetch(OPENAI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
          { role: 'user', content: prompt }
        ],
        temperature: 0.7,
        max_tokens: 1000
      })
    })

    if (!response.ok) {
      throw new Error(`OpenAI API 오류: ${response.status}`)
    }

    const data = await response.json()
    return data.choices[0]?.message?.content || null
  } catch (error) {
    console.error('OpenAI API 호출 오류:', error)
    return null
  }
}

// AI 기반 맞춤형 피드백 생성
async function generateAIFeedback(step, userAnswer, correctAnswer, problem, context = {}) {
  const systemPrompt = `당신은 중학교 2학년 학생을 가르치는 친절한 수학 선생님입니다. 
학생의 답을 긍정적이고 격려하는 톤으로 피드백을 제공하세요.
한국어로 답변하세요.`

  let prompt = `학생이 연립방정식 문제를 풀고 있습니다.\n\n`
  prompt += `문제: ${problem.question}\n\n`
  prompt += `단계: ${step}\n`
  prompt += `학생의 답: ${userAnswer}\n`
  prompt += `정답: ${correctAnswer}\n\n`
  
  if (context.method) {
    prompt += `사용한 풀이 방법: ${context.method}\n`
  }
  if (context.explanation) {
    prompt += `설명: ${context.explanation}\n`
  }
  
  prompt += `\n학생에게 도움이 되는 긍정적이고 구체적인 피드백을 제공해주세요. 
틀렸다면 왜 틀렸는지, 어떻게 개선할 수 있는지 알려주세요.`

  const feedback = await callOpenAI(prompt, systemPrompt)
  return feedback || `정확해요! 👍 잘하고 있어요!`
}

// AI 기반 힌트 생성
async function generateAIHint(step, problem, userProgress = {}) {
  const systemPrompt = `당신은 중학교 2학년 학생을 가르치는 친절한 수학 선생님입니다.
학생이 문제를 풀 수 있도록 단서를 주되, 정답을 직접 말하지는 마세요.
한국어로 답변하세요.`

  let prompt = `학생이 연립방정식 문제를 풀고 있습니다.\n\n`
  prompt += `문제: ${problem.question}\n\n`
  prompt += `현재 단계: ${step}\n`
  
  if (userProgress.variables) {
    prompt += `설정한 미지수: ${userProgress.variables.join(', ')}\n`
  }
  if (userProgress.equations) {
    prompt += `만든 식: ${userProgress.equations.map(eq => eq.eq || eq).join(', ')}\n`
  }
  
  prompt += `\n학생이 다음 단계로 나아갈 수 있도록 도움이 되는 힌트를 제공해주세요. 
정답을 직접 말하지 말고, 생각할 수 있는 방향을 제시해주세요.`

  const hint = await callOpenAI(prompt, systemPrompt)
  return hint || '문제를 다시 읽어보고, 주어진 조건을 하나씩 식으로 표현해보세요!'
}

// AI 기반 문제 생성 (선택적 기능)
async function generateAIProblem(topic = '연립방정식 활용 문제') {
  const systemPrompt = `당신은 중학교 2학년 수학 문제를 만드는 전문가입니다.
연립방정식 활용 문제를 만들어주세요. 미지수는 2개로 제한하세요.
한국어로 답변하세요.`

  const prompt = `${topic}에 대한 중학교 2학년 수준의 연립방정식 활용 문제를 만들어주세요.
문제, 미지수 2개, 두 개의 방정식, 그리고 해(x, y 값)를 포함해서 JSON 형식으로 제공해주세요.`

  const response = await callOpenAI(prompt, systemPrompt)
  return response
}

// 문제 데이터베이스
const problems = [
  {
    id: 1,
    question: "어느 마트에서 사과와 배를 샀습니다. 사과는 개당 800원, 배는 개당 1200원입니다. 사과와 배를 합쳐서 15개를 샀고, 총 금액은 15200원이었습니다. 사과는 몇 개, 배는 몇 개를 샀을까요?",
    variables: ["사과의 개수", "배의 개수"],
    equations: [
      { description: "사과와 배의 총 개수", equation: "x + y = 15" },
      { description: "총 금액", equation: "800x + 1200y = 15200" }
    ],
    solution: { x: 7, y: 8 },
    steps: {
      step1: {
        hints: [
          "사과와 배의 개수를 각각 다른 미지수로 두면 좋겠어요.",
          "사과의 개수를 x, 배의 개수를 y로 설정하면 어떨까요?"
        ]
      },
      step2: {
        hints: [
          "첫 번째 식: 사과 x개 + 배 y개 = 15개 → x + y = 15",
          "두 번째 식: 사과 x개의 금액 + 배 y개의 금액 = 15200원 → 800x + 1200y = 15200"
        ],
        guidedQuestions: [
          {
            question: "사과의 개수가 x개라면, 사과의 가격을 식으로 표현하면? (개당 800원)",
            answer: "800x",
            explanation: "사과 1개가 800원이므로, x개를 사면 800 × x = 800x 원이에요!"
          },
          {
            question: "배의 개수가 y개라면, 배의 가격을 식으로 표현하면? (개당 1200원)",
            answer: "1200y",
            explanation: "배 1개가 1200원이므로, y개를 사면 1200 × y = 1200y 원이에요!"
          },
          {
            question: "사과와 배의 총 가격을 식으로 표현하면?",
            answer: "800x + 1200y",
            explanation: "사과 가격(800x)과 배 가격(1200y)을 더하면 총 가격이에요: 800x + 1200y"
          },
          {
            question: "사과와 배를 합쳐서 15개를 샀다고 했어요. 이를 식으로 표현하면?",
            answer: "x + y = 15",
            explanation: "사과 x개 + 배 y개 = 총 15개이므로 x + y = 15예요!"
          },
          {
            question: "총 금액이 15200원이었다고 했어요. 이를 식으로 표현하면?",
            answer: "800x + 1200y = 15200",
            explanation: "총 가격(800x + 1200y)이 15200원이므로 800x + 1200y = 15200이에요!"
          }
        ]
      },
      step3: {
        methods: [
          {
            name: "대입법",
            recommendation: "이 문제에서는 첫 번째 식이 간단하므로 대입법이 적합합니다.",
            reason: "x + y = 15에서 x = 15 - y로 쉽게 표현할 수 있어요!",
            steps: [
              { question: "첫 번째 식에서 x를 y로 표현하면?", answer: "x = 15 - y", explanation: "등식의 성질: 등식의 양변에 같은 수를 빼야 합니다. x + y = 15에서 양변에 y를 빼면 x = 15 - y가 됩니다." },
              { question: "x = 15 - y를 두 번째 식에 대입하면?", answer: "800(15 - y) + 1200y = 15200", explanation: "800x + 1200y = 15200에서 x 대신 (15 - y)를 넣습니다." },
              { question: "좌변에서 괄호를 풀고 계산하면?", answer: "12000 - 800y + 1200y = 15200", explanation: "좌변에서 괄호를 풉니다. 800(15 - y) = 800 × 15 - 800 × y = 12000 - 800y이므로 좌변: 12000 - 800y + 1200y, 우변은 그대로 15200입니다." },
              { question: "좌변에서 y 항을 정리하면?", answer: "12000 + 400y = 15200", explanation: "등식의 양변에서 동류항을 정리하면: 좌변에서 -800y + 1200y = 400y가 되므로 12000 + 400y = 15200입니다." },
              { question: "좌변과 우변에서 상수를 빼어 400y의 값을 구하면?", answer: "400y = 3200", explanation: "등식의 성질: 등식의 양변에 같은 수를 빼야 합니다. 12000 + 400y = 15200에서 양변에 12000을 빼면 좌변: 12000 + 400y - 12000 = 400y, 우변: 15200 - 12000 = 3200이므로 400y = 3200입니다." },
              { question: "좌변과 우변을 400으로 나누어 y의 값은?", answer: "y = 8", explanation: "등식의 성질: 등식의 양변을 같은 수로 나누어야 합니다. 400y = 3200에서 양변을 400으로 나누면 좌변: 400y ÷ 400 = y, 우변: 3200 ÷ 400 = 8이므로 y = 8입니다." },
              { question: "우변에서 계산하여 x의 값은?", answer: "x = 7", explanation: "등식의 우변에서 계산합니다. x = 15 - y = 15 - 8 = 7입니다." }
            ]
          },
          {
            name: "가감법",
            recommendation: "이 문제에서는 가감법도 가능하지만 대입법이 더 간단합니다.",
            reason: "첫 번째 식이 간단하므로 대입법이 더 쉬워요!",
            steps: [
              { question: "첫 번째 식에 800을 곱하면?", answer: "800x + 800y = 12000", explanation: "등식의 성질: 등식의 양변에 같은 수를 곱해야 합니다. x + y = 15의 양변에 800을 곱하면 800x + 800y = 12000이 됩니다." },
              { question: "좌변과 우변에서 두 번째 식에서 첫 번째 식을 빼면?", answer: "400y = 3200", explanation: "등식의 양변에서 빼기를 수행합니다. 좌변: (800x + 1200y) - (800x + 800y) = 400y, 우변: 15200 - 12000 = 3200이므로 400y = 3200입니다." },
              { question: "좌변과 우변을 400으로 나누어 y의 값은?", answer: "y = 8", explanation: "등식의 성질: 등식의 양변을 같은 수로 나누어야 합니다. 400y = 3200에서 양변을 400으로 나누면 좌변: 400y ÷ 400 = y, 우변: 3200 ÷ 400 = 8이므로 y = 8입니다." },
              { question: "y = 8을 첫 번째 식에 대입하면?", answer: "x + 8 = 15", explanation: "x + y = 15에 y = 8을 대입합니다." },
              { question: "좌변과 우변에서 8을 빼어 x의 값은?", answer: "x = 7", explanation: "등식의 성질: 등식의 양변에 같은 수를 빼야 합니다. x + 8 = 15에서 양변에 8을 빼면 좌변: x + 8 - 8 = x, 우변: 15 - 8 = 7이므로 x = 7입니다." }
            ]
          }
        ]
      }
    }
  },
  {
    id: 2,
    question: "두 자리 수가 있습니다. 십의 자리 숫자와 일의 자리 숫자의 합은 12이고, 십의 자리 숫자는 일의 자리 숫자의 2배보다 3이 작습니다. 이 두 자리 수를 구하세요.",
    variables: ["십의 자리 숫자", "일의 자리 숫자"],
    equations: [
      { description: "십의 자리와 일의 자리 숫자의 합", equation: "x + y = 12" },
      { description: "십의 자리 숫자와 일의 자리 숫자의 관계", equation: "x = 2y - 3" }
    ],
    solution: { x: 7, y: 5 },
    steps: {
      step1: {
        hints: [
          "십의 자리 숫자와 일의 자리 숫자를 각각 다른 미지수로 두면 좋겠어요.",
          "십의 자리 숫자를 x, 일의 자리 숫자를 y로 설정하면 어떨까요?"
        ]
      },
      step2: {
        hints: [
          "첫 번째 식: 십의 자리 숫자 + 일의 자리 숫자 = 12 → x + y = 12",
          "두 번째 식: 십의 자리 숫자 = 일의 자리 숫자의 2배 - 3 → x = 2y - 3"
        ],
        guidedQuestions: [
          {
            question: "십의 자리 숫자가 x, 일의 자리 숫자가 y라면, 이 두 자리 수를 식으로 표현하면?",
            answer: "10x + y",
            explanation: "십의 자리 숫자가 x이므로 10 × x = 10x, 일의 자리 숫자가 y이므로 두 자리 수는 10x + y예요!"
          },
          {
            question: "십의 자리 숫자와 일의 자리 숫자의 합이 12라고 했어요. 이를 식으로 표현하면?",
            answer: "x + y = 12",
            explanation: "십의 자리 숫자(x)와 일의 자리 숫자(y)를 더하면 12이므로 x + y = 12예요!"
          },
          {
            question: "일의 자리 숫자의 2배를 식으로 표현하면?",
            answer: "2y",
            explanation: "일의 자리 숫자가 y이므로, 그 2배는 2 × y = 2y예요!"
          },
          {
            question: "십의 자리 숫자는 일의 자리 숫자의 2배보다 3이 작다고 했어요. 이를 식으로 표현하면?",
            answer: "x = 2y - 3",
            explanation: "십의 자리 숫자(x)는 일의 자리 숫자의 2배(2y)보다 3이 작으므로 x = 2y - 3이에요!"
          }
        ]
      },
      step3: {
        methods: [
          {
            name: "대입법",
            recommendation: "이 문제에서는 두 번째 식에서 x를 이미 y로 표현했으므로 대입법이 매우 적합합니다.",
            reason: "x = 2y - 3이 바로 주어져 있어서 대입하기 쉬워요!",
            steps: [
              { question: "x = 2y - 3을 첫 번째 식에 대입하면?", answer: "(2y - 3) + y = 12", explanation: "x + y = 12에서 x 대신 (2y - 3)를 넣습니다." },
              { question: "좌변에서 괄호를 풀고 y 항을 정리하면?", answer: "3y - 3 = 12", explanation: "등식의 양변에서 동류항을 정리합니다. 좌변: (2y - 3) + y = 2y + y - 3 = 3y - 3, 우변은 그대로 12이므로 3y - 3 = 12입니다." },
              { question: "좌변과 우변에 3을 더하여 상수를 옮기면?", answer: "3y = 15", explanation: "등식의 성질: 등식의 양변에 같은 수를 더해야 합니다. 3y - 3 = 12에서 양변에 3을 더하면 좌변: 3y - 3 + 3 = 3y, 우변: 12 + 3 = 15이므로 3y = 15입니다." },
              { question: "좌변과 우변을 3으로 나누어 y의 값은?", answer: "y = 5", explanation: "등식의 성질: 등식의 양변을 같은 수로 나누어야 합니다. 3y = 15에서 양변을 3으로 나누면 좌변: 3y ÷ 3 = y, 우변: 15 ÷ 3 = 5이므로 y = 5입니다." },
              { question: "y = 5를 x = 2y - 3에 대입하면?", answer: "x = 2 × 5 - 3", explanation: "y = 5를 대입합니다." },
              { question: "우변에서 계산하여 x의 값은?", answer: "x = 7", explanation: "등식의 우변에서 계산합니다. x = 2 × 5 - 3 = 10 - 3 = 7입니다." }
            ]
          },
          {
            name: "가감법",
            recommendation: "이 문제에서는 가감법보다 대입법이 더 간단합니다.",
            reason: "x = 2y - 3이 주어져 있어 대입법이 훨씬 쉬워요!",
            steps: [
              { question: "두 번째 식에서 미지수를 같은 변으로 이항하면?", answer: "x - 2y = -3", explanation: "등식의 성질: 등식의 양변에 같은 수를 더하거나 빼야 합니다. x = 2y - 3에서 양변에 -2y를 더하면 좌변: x - 2y, 우변: 2y - 3 - 2y = -3이므로 x - 2y = -3입니다." },
              { question: "좌변과 우변에서 첫 번째 식에서 두 번째 식을 빼면?", answer: "3y = 15", explanation: "등식의 양변에서 빼기를 수행합니다. 첫 번째 식: x + y = 12, 두 번째 식: x - 2y = -3을 빼면 좌변: (x + y) - (x - 2y) = x + y - x + 2y = 3y, 우변: 12 - (-3) = 12 + 3 = 15이므로 3y = 15입니다." },
              { question: "좌변과 우변을 3으로 나누어 y의 값은?", answer: "y = 5", explanation: "등식의 성질: 등식의 양변을 같은 수로 나누어야 합니다. 3y = 15에서 양변을 3으로 나누면 좌변: 3y ÷ 3 = y, 우변: 15 ÷ 3 = 5이므로 y = 5입니다." },
              { question: "y = 5를 두 번째 식에 대입하면?", answer: "x = 2 × 5 - 3", explanation: "x = 2y - 3에 y = 5를 대입합니다." },
              { question: "x의 값은?", answer: "x = 7", explanation: "x = 10 - 3 = 7입니다." }
            ]
          }
        ]
      }
    }
  },
  {
    id: 3,
    question: "어떤 학급에서 남학생 수는 여학생 수보다 5명 많습니다. 남학생과 여학생을 합치면 35명입니다. 남학생 수와 여학생 수는 각각 몇 명일까요?",
    variables: ["남학생 수", "여학생 수"],
    equations: [
      { description: "남학생 수와 여학생 수의 차이", equation: "x = y + 5" },
      { description: "남학생과 여학생의 총 수", equation: "x + y = 35" }
    ],
    solution: { x: 20, y: 15 },
    steps: {
      step1: {
        hints: [
          "남학생 수와 여학생 수를 각각 다른 미지수로 두면 좋겠어요.",
          "남학생 수를 x명, 여학생 수를 y명으로 설정하면 어떨까요?"
        ]
      },
      step2: {
        hints: [
          "첫 번째 식: 남학생 수 = 여학생 수 + 5 → x = y + 5",
          "두 번째 식: 남학생 수 + 여학생 수 = 35명 → x + y = 35"
        ],
        guidedQuestions: [
          {
            question: "남학생 수가 여학생 수보다 5명 많다고 했어요. 이를 식으로 표현하면?",
            answer: "x = y + 5",
            explanation: "남학생 수(x)는 여학생 수(y)보다 5명 많으므로 x = y + 5예요!"
          },
          {
            question: "남학생과 여학생을 합치면 35명이라고 했어요. 이를 식으로 표현하면?",
            answer: "x + y = 35",
            explanation: "남학생 수(x)와 여학생 수(y)를 더하면 35명이므로 x + y = 35예요!"
          }
        ]
      },
      step3: {
        methods: [
          {
            name: "대입법",
            recommendation: "이 문제에서는 첫 번째 식이 x = y + 5로 이미 표현되어 있어 대입법이 매우 적합합니다.",
            reason: "x가 y로 이미 표현되어 있어서 대입하기 쉬워요!",
            steps: [
              { question: "x = y + 5를 두 번째 식에 대입하면?", answer: "(y + 5) + y = 35", explanation: "x + y = 35에서 x 대신 (y + 5)를 넣습니다." },
              { question: "좌변에서 y 항을 정리하면?", answer: "2y + 5 = 35", explanation: "등식의 양변에서 동류항을 정리합니다. 좌변: (y + 5) + y = y + y + 5 = 2y + 5, 우변은 그대로 35이므로 2y + 5 = 35입니다." },
              { question: "좌변과 우변에서 5를 빼어 상수를 옮기면?", answer: "2y = 30", explanation: "등식의 성질: 등식의 양변에 같은 수를 빼야 합니다. 2y + 5 = 35에서 양변에 5를 빼면 좌변: 2y + 5 - 5 = 2y, 우변: 35 - 5 = 30이므로 2y = 30입니다." },
              { question: "좌변과 우변을 2로 나누어 y의 값은?", answer: "y = 15", explanation: "등식의 성질: 등식의 양변을 같은 수로 나누어야 합니다. 2y = 30에서 양변을 2로 나누면 좌변: 2y ÷ 2 = y, 우변: 30 ÷ 2 = 15이므로 y = 15입니다." },
              { question: "y = 15를 x = y + 5에 대입하면?", answer: "x = 15 + 5", explanation: "y = 15를 대입합니다." },
              { question: "우변에서 계산하여 x의 값은?", answer: "x = 20", explanation: "등식의 우변에서 계산합니다. x = 15 + 5 = 20입니다." }
            ]
          },
          {
            name: "가감법",
            recommendation: "이 문제에서는 가감법도 사용할 수 있지만, x = y + 5가 주어져 있어 대입법이 더 간단합니다.",
            reason: "첫 번째 식을 변형해야 하므로 대입법이 더 쉬워요!",
            steps: [
              { question: "첫 번째 식에서 미지수를 같은 변으로 이항하면?", answer: "x - y = 5", explanation: "등식의 성질: 등식의 양변에 같은 수를 빼야 합니다. x = y + 5에서 양변에 y를 빼면 좌변: x - y, 우변: y + 5 - y = 5이므로 x - y = 5입니다. 이제 두 식 모두 미지수가 좌변에 있습니다." },
              { question: "좌변과 우변에서 두 번째 식과 더하면?", answer: "2x = 40", explanation: "등식의 양변에서 더하기를 수행합니다. 첫 번째 식: x - y = 5, 두 번째 식: x + y = 35를 더하면 좌변: (x - y) + (x + y) = x - y + x + y = 2x, 우변: 5 + 35 = 40이므로 2x = 40입니다." },
              { question: "좌변과 우변을 2로 나누어 x의 값은?", answer: "x = 20", explanation: "등식의 성질: 등식의 양변을 같은 수로 나누어야 합니다. 2x = 40에서 양변을 2로 나누면 좌변: 2x ÷ 2 = x, 우변: 40 ÷ 2 = 20이므로 x = 20입니다." },
              { question: "x = 20을 두 번째 식에 대입하면?", answer: "20 + y = 35", explanation: "x + y = 35에 x = 20을 대입합니다." },
              { question: "좌변과 우변에서 20을 빼어 y의 값은?", answer: "y = 15", explanation: "등식의 성질: 등식의 양변에 같은 수를 빼야 합니다. 20 + y = 35에서 양변에 20을 빼면 좌변: 20 + y - 20 = y, 우변: 35 - 20 = 15이므로 y = 15입니다." }
            ]
          }
        ]
      }
    }
  },
  {
    id: 4,
    question: "연필 1자루의 가격은 지우개 1개의 가격보다 200원 비쌉니다. 연필 3자루와 지우개 2개의 가격의 합은 4100원입니다. 연필 1자루와 지우개 1개의 가격은 각각 얼마일까요?",
    variables: ["연필 1자루의 가격", "지우개 1개의 가격"],
    equations: [
      { description: "연필과 지우개 가격의 차이", equation: "x = y + 200" },
      { description: "연필 3자루와 지우개 2개의 총 가격", equation: "3x + 2y = 4100" }
    ],
    solution: { x: 900, y: 700 },
    steps: {
      step1: {
        hints: [
          "연필 1자루의 가격과 지우개 1개의 가격을 각각 다른 미지수로 두면 좋겠어요.",
          "연필 1자루의 가격을 x원, 지우개 1개의 가격을 y원으로 설정하면 어떨까요?"
        ]
      },
      step2: {
        hints: [
          "첫 번째 식: 연필 1자루 가격 = 지우개 1개 가격 + 200원 → x = y + 200",
          "두 번째 식: 연필 3자루 가격 + 지우개 2개 가격 = 4100원 → 3x + 2y = 4100"
        ],
        guidedQuestions: [
          {
            question: "연필 1자루의 가격이 x원, 지우개 1개의 가격이 y원이라면, 연필 3자루의 가격을 식으로 표현하면?",
            answer: "3x",
            explanation: "연필 1자루가 x원이므로, 3자루는 3 × x = 3x 원이에요!"
          },
          {
            question: "지우개 2개의 가격을 식으로 표현하면?",
            answer: "2y",
            explanation: "지우개 1개가 y원이므로, 2개는 2 × y = 2y 원이에요!"
          },
          {
            question: "연필 3자루와 지우개 2개의 총 가격을 식으로 표현하면?",
            answer: "3x + 2y",
            explanation: "연필 3자루 가격(3x)과 지우개 2개 가격(2y)을 더하면 총 가격이에요: 3x + 2y"
          },
          {
            question: "연필 1자루의 가격은 지우개 1개의 가격보다 200원 비쌌어요. 이를 식으로 표현하면?",
            answer: "x = y + 200",
            explanation: "연필 가격(x)은 지우개 가격(y)보다 200원 비싸므로 x = y + 200이에요!"
          },
          {
            question: "연필 3자루와 지우개 2개의 가격의 합이 4100원이라고 했어요. 이를 식으로 표현하면?",
            answer: "3x + 2y = 4100",
            explanation: "총 가격(3x + 2y)이 4100원이므로 3x + 2y = 4100이에요!"
          }
        ]
      },
      step3: {
        methods: [
          {
            name: "대입법",
            recommendation: "이 문제에서는 첫 번째 식이 x = y + 200으로 이미 표현되어 있어 대입법이 매우 적합합니다.",
            reason: "x가 y로 이미 표현되어 있어서 대입하기 쉬워요!",
            steps: [
              { question: "x = y + 200을 두 번째 식에 대입하면?", answer: "3(y + 200) + 2y = 4100", explanation: "3x + 2y = 4100에서 x 대신 (y + 200)를 넣습니다." },
              { question: "좌변에서 괄호를 풀면?", answer: "3y + 600 + 2y = 4100", explanation: "등식의 양변에서 괄호를 풉니다. 좌변: 3(y + 200) + 2y = 3y + 600 + 2y, 우변은 그대로 4100이므로 3y + 600 + 2y = 4100입니다." },
              { question: "좌변에서 y 항을 정리하면?", answer: "5y + 600 = 4100", explanation: "등식의 양변에서 동류항을 정리합니다. 좌변: 3y + 600 + 2y = 3y + 2y + 600 = 5y + 600, 우변은 그대로 4100이므로 5y + 600 = 4100입니다." },
              { question: "좌변과 우변에서 600을 빼어 상수를 옮기면?", answer: "5y = 3500", explanation: "등식의 성질: 등식의 양변에 같은 수를 빼야 합니다. 5y + 600 = 4100에서 양변에 600을 빼면 좌변: 5y + 600 - 600 = 5y, 우변: 4100 - 600 = 3500이므로 5y = 3500입니다." },
              { question: "좌변과 우변을 5로 나누어 y의 값은?", answer: "y = 700", explanation: "등식의 성질: 등식의 양변을 같은 수로 나누어야 합니다. 5y = 3500에서 양변을 5로 나누면 좌변: 5y ÷ 5 = y, 우변: 3500 ÷ 5 = 700이므로 y = 700입니다." },
              { question: "y = 700을 x = y + 200에 대입하면?", answer: "x = 700 + 200", explanation: "y = 700을 대입합니다." },
              { question: "우변에서 계산하여 x의 값은?", answer: "x = 900", explanation: "등식의 우변에서 계산합니다. x = 700 + 200 = 900입니다." }
            ]
          },
          {
            name: "가감법",
            recommendation: "이 문제에서는 가감법도 사용할 수 있지만, x = y + 200이 주어져 있어 대입법이 더 간단합니다.",
            reason: "첫 번째 식을 변형해야 하므로 대입법이 더 쉬워요!",
            steps: [
              { question: "첫 번째 식에서 미지수를 같은 변으로 이항하면?", answer: "x - y = 200", explanation: "등식의 성질: 등식의 양변에 같은 수를 빼야 합니다. x = y + 200에서 양변에 y를 빼면 좌변: x - y, 우변: y + 200 - y = 200이므로 x - y = 200입니다. 이제 두 식 모두 미지수가 좌변에 있습니다." },
              { question: "첫 번째 식에 3을 곱하면?", answer: "3x - 3y = 600", explanation: "등식의 성질: 등식의 양변에 같은 수를 곱해야 합니다. x - y = 200의 양변에 3을 곱하면 좌변: 3(x - y) = 3x - 3y, 우변: 200 × 3 = 600이므로 3x - 3y = 600입니다." },
              { question: "좌변과 우변에서 두 번째 식에서 첫 번째 식을 빼면?", answer: "5y = 3500", explanation: "등식의 양변에서 빼기를 수행합니다. 두 번째 식: 3x + 2y = 4100, 첫 번째 식: 3x - 3y = 600을 빼면 좌변: (3x + 2y) - (3x - 3y) = 3x + 2y - 3x + 3y = 5y, 우변: 4100 - 600 = 3500이므로 5y = 3500입니다." },
              { question: "좌변과 우변을 5로 나누어 y의 값은?", answer: "y = 700", explanation: "등식의 성질: 등식의 양변을 같은 수로 나누어야 합니다. 5y = 3500에서 양변을 5로 나누면 좌변: 5y ÷ 5 = y, 우변: 3500 ÷ 5 = 700이므로 y = 700입니다." },
              { question: "y = 700을 첫 번째 식에 대입하면?", answer: "x = 700 + 200", explanation: "x = y + 200에 y = 700을 대입합니다." },
              { question: "우변에서 계산하여 x의 값은?", answer: "x = 900", explanation: "등식의 우변에서 계산합니다. x = 700 + 200 = 900입니다." }
            ]
          }
        ]
      }
    }
  }
]

// 개념 설명 데이터
const conceptExplanations = {
  "변수": "미지수는 중학교 1학년에서 처음 배웠던 개념이에요. 아직 값을 모르는 수를 문자(보통 x, y)로 나타낸 것을 말해요. 예를 들어 '어떤 수를 x라고 하면'이라고 할 때 x가 미지수예요.",
  "미지수": "미지수는 중학교 1학년에서 처음 배웠던 개념이에요. 아직 값을 모르는 수를 문자(보통 x, y)로 나타낸 것을 말해요. 예를 들어 '어떤 수를 x라고 하면'이라고 할 때 x가 미지수예요.",
  "식": "식은 중학교 1학년에서 배웠던 내용이에요. 숫자, 문자, 연산기호를 사용하여 나타낸 것을 말해요. 예를 들어 x + 5, 2y - 3 같은 것들이 식이에요.",
  "방정식": "방정식은 중학교 1학년에서 배웠던 개념이에요. 등호(=)를 사용하여 두 식을 연결한 것을 말해요. 예를 들어 x + 5 = 10, 2y - 3 = 7 같은 것들이 방정식이에요.",
  "연립방정식": "연립방정식은 중학교 2학년에서 배우는 내용이에요! 두 개 이상의 미지수를 포함한 두 개 이상의 방정식을 동시에 만족하는 해를 구하는 것을 말해요. 예를 들어 x + y = 5와 x - y = 1을 동시에 만족하는 x, y 값을 구하는 것이에요.",
  "대입법": "대입법은 중학교 2학년에서 배우는 연립방정식 풀이 방법이에요! 한 방정식에서 한 미지수를 다른 미지수로 표현한 후, 다른 방정식에 대입하여 해를 구하는 방법이에요.",
  "가감법": "가감법은 중학교 2학년에서 배우는 연립방정식 풀이 방법이에요! 두 방정식을 더하거나 빼서 한 미지수를 소거한 후 해를 구하는 방법이에요.",
  "미지수": "미지수는 중학교 1학년에서 배웠던 개념이에요. 아직 값을 모르는 수를 말해요. 방정식에서 x, y 같은 문자가 미지수예요.",
  "해": "해는 중학교 1학년에서 배웠던 개념이에요. 방정식을 참이 되게 하는 미지수의 값을 말해요. 예를 들어 x + 5 = 10의 해는 x = 5예요."
}

// 앱 상태
let currentState = {
  currentProblemIndex: 0,
  currentStep: 'intro', // intro, step1, step2, step3, step4, complete
  previousStep: 'intro', // 개념 설명으로 갈 때 이전 단계를 저장
  step2SubStep: 0, // 2단계의 서브 단계 (0, 1, 2, ...)
  step2AnswersShown: {}, // 2단계에서 정답일 때만 표시할 답 (키: 서브 단계 인덱스)
  userAnswers: {
    variables: [],
    equations: [],
    solution: {},
    step2Answers: [] // 2단계 서브 단계별 답변
  },
  showConcept: null,
  showHelp: false, // 도와줘 모달 표시 여부
  wrongEquations: [], // 틀린 식 정보 저장 (['eq1', 'eq2'])
  step2WrongInputs: {}, // 2단계 틀린 입력값 저장
  selectedMethod: null, // 3단계에서 선택한 풀이 방법
  step3SubStep: 0, // 3단계의 서브 단계
  step3Answers: {} // 3단계 단계별 답변
}

// DOM 업데이트 함수
function updateApp() {
  const app = document.querySelector('#app')
  const problem = problems[currentState.currentProblemIndex]
  
  if (currentState.showConcept) {
    app.innerHTML = renderConceptExplanation(currentState.showConcept)
    attachEventListeners()
    renderKaTeX()
    return
  }
  
  switch (currentState.currentStep) {
    case 'intro':
      app.innerHTML = renderIntro(problem)
      break
    case 'step1':
      app.innerHTML = renderStep1(problem)
      break
    case 'step2':
      app.innerHTML = renderStep2(problem)
      break
    case 'step3':
      app.innerHTML = renderStep3(problem)
      break
    case 'step4':
      app.innerHTML = renderStep4(problem)
      break
    case 'complete':
      app.innerHTML = renderComplete(problem)
      break
  }
  
  attachEventListeners()
  renderKaTeX()
}

// KaTeX 자동 렌더링 함수
function renderKaTeX() {
  // KaTeX가 로드되었는지 확인
  if (typeof renderMathInElement !== 'undefined') {
    const app = document.querySelector('#app')
    if (app) {
      // 약간의 지연을 두어 DOM이 완전히 업데이트된 후 렌더링
      setTimeout(() => {
        renderMathInElement(app, {
          delimiters: [
            {left: '$$', right: '$$', display: true},
            {left: '$', right: '$', display: false},
            {left: '\\[', right: '\\]', display: true},
            {left: '\\(', right: '\\)', display: false}
          ],
          throwOnError: false
        })
      }, 10)
    }
  }
}

// 렌더링 함수들
function renderIntro(problem) {
  return `
    <div class="container">
      <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
      <div class="problem-card">
        <h2>문제 ${problem.id}</h2>
        <p class="problem-text">${problem.question}</p>
        <button class="btn btn-primary" data-action="start">문제 풀이 시작하기</button>
        <button class="btn btn-secondary" data-action="ask-concept" data-concept="연립방정식">연립방정식이 뭐예요?</button>
    </div>
      <div class="nav-buttons">
        ${currentState.currentProblemIndex > 0 ? `<button class="btn btn-small" data-action="prev-problem">← 이전 문제</button>` : ''}
        ${currentState.currentProblemIndex < problems.length - 1 ? `<button class="btn btn-small" data-action="next-problem">다음 문제 →</button>` : ''}
      </div>
  </div>
`
}

function renderStep1(problem) {
  const userVars = currentState.userAnswers.variables || []
  return `
    <div class="container">
      <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
      <div class="progress-bar">
        <div class="progress-step active">1단계</div>
        <div class="progress-step">2단계</div>
        <div class="progress-step">3단계</div>
        <div class="progress-step">4단계</div>
      </div>
      <div class="problem-card">
        <h2>1단계: 미지수 찾기</h2>
        <p class="problem-text">${problem.question}</p>
        <div class="instruction">
          <p>💡 <strong>미지수란?</strong> 아직 값을 모르는 수를 문자(보통 <span class="math-inline">${renderLatex('x')}</span>, <span class="math-inline">${renderLatex('y')}</span>)로 나타낸 거예요.</p>
          <button class="btn-link" data-action="ask-concept" data-concept="미지수">미지수에 대해 더 알아보기</button>
        </div>
        <div class="input-section">
          <label>이 문제에서 구해야 하는 것은 무엇인가요? (미지수 2개를 입력하세요)</label>
          <div class="variable-inputs">
            <input type="text" id="var1" placeholder="첫 번째 미지수 (예: 사과의 개수)" value="${userVars[0] || ''}">
            <input type="text" id="var2" placeholder="두 번째 미지수 (예: 배의 개수)" value="${userVars[1] || ''}">
          </div>
          <button class="btn btn-primary" data-action="check-step1">확인하기</button>
        </div>
        <div style="display: flex; gap: 10px; margin-top: 15px;">
          <button class="btn btn-secondary" data-action="hint-step1">힌트 보기</button>
          <button class="btn btn-help" data-action="help-step1">💬 도와줘</button>
        </div>
        ${currentState.hintShown ? `<div class="hint-box">${problem.steps.step1.hints.join('<br>')}</div>` : ''}
        ${currentState.showHelp && currentState.currentStep === 'step1' ? renderHelpStep1(problem) : ''}
      </div>
    </div>
  `
}

function renderStep2(problem) {
  const userVars = currentState.userAnswers.variables || []
  const userEqs = currentState.userAnswers.equations || []
  const guidedQuestions = problem.steps.step2.guidedQuestions || []
  const currentSubStep = currentState.step2SubStep || 0
  const step2Answers = currentState.userAnswers.step2Answers || []
  
  // 모든 질문을 완료했으면 최종 식 입력 화면
  if (currentSubStep >= guidedQuestions.length) {
    return `
      <div class="container">
        <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
        <div class="progress-bar">
          <div class="progress-step completed">1단계</div>
          <div class="progress-step active">2단계</div>
          <div class="progress-step">3단계</div>
          <div class="progress-step">4단계</div>
        </div>
        <div class="problem-card">
          <h2>2단계: 최종 식 만들기</h2>
          <p class="problem-text">${problem.question}</p>
          <div class="variables-display">
            <p>✓ 미지수: ${userVars[0]} = <span class="math-inline">${renderLatex('x')}</span>, ${userVars[1]} = <span class="math-inline">${renderLatex('y')}</span></p>
          </div>
          <div class="instruction">
            <p>💡 단계별로 생각한 내용을 바탕으로 두 개의 최종 식을 만들어보세요!</p>
          </div>
          <div class="input-section">
            <label>첫 번째 식을 만드세요:</label>
            <div class="equation-input">
              <input type="text" id="eq1-desc" placeholder="식의 설명 (예: 사과와 배의 총 개수)" value="${currentState.step2WrongInputs?.eq1Desc || userEqs[0]?.desc || ''}">
              <input type="text" id="eq1" 
                     class="${currentState.wrongEquations.includes('eq1') ? 'input-error' : ''}"
                     placeholder="식 (예: x + y = 15)" 
                     value="${currentState.step2WrongInputs?.eq1 || userEqs[0]?.eq || ''}">
              ${currentState.wrongEquations.includes('eq1') ? '<span class="error-indicator">⚠️ 이 식을 다시 확인해주세요</span>' : ''}
            </div>
            <label>두 번째 식을 만드세요:</label>
            <div class="equation-input">
              <input type="text" id="eq2-desc" placeholder="식의 설명 (예: 총 금액)" value="${currentState.step2WrongInputs?.eq2Desc || userEqs[1]?.desc || ''}">
              <input type="text" id="eq2" 
                     class="${currentState.wrongEquations.includes('eq2') ? 'input-error' : ''}"
                     placeholder="식 (예: 800x + 1200y = 15200)" 
                     value="${currentState.step2WrongInputs?.eq2 || userEqs[1]?.eq || ''}">
              ${currentState.wrongEquations.includes('eq2') ? '<span class="error-indicator">⚠️ 이 식을 다시 확인해주세요</span>' : ''}
            </div>
            <button class="btn btn-primary" data-action="check-step2">확인하기</button>
          </div>
          <div style="display: flex; gap: 10px; margin-top: 15px;">
            <button class="btn btn-secondary" data-action="step2-back">이전 단계로</button>
            <button class="btn btn-help" data-action="help-step2">💬 도와줘</button>
          </div>
          ${currentState.showHelp && currentState.currentStep === 'step2' ? renderHelpStep2(problem) : ''}
        </div>
      </div>
    `
  }
  
  // 현재 질문 표시
  const currentQuestion = guidedQuestions[currentSubStep]
  
  return `
    <div class="container">
      <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
      <div class="progress-bar">
        <div class="progress-step completed">1단계</div>
        <div class="progress-step active">2단계 (${currentSubStep + 1}/${guidedQuestions.length})</div>
        <div class="progress-step">3단계</div>
        <div class="progress-step">4단계</div>
      </div>
      <div class="problem-card">
        <h2>2단계: 식 만들기 - 단계별 생각해보기</h2>
        <p class="problem-text">${problem.question}</p>
        <div class="variables-display">
          <p>✓ 미지수: ${userVars[0]} = <span class="math-inline">${renderLatex('x')}</span>, ${userVars[1]} = <span class="math-inline">${renderLatex('y')}</span></p>
        </div>
        
        <div class="guided-question-card">
          <div class="question-number">질문 ${currentSubStep + 1}/${guidedQuestions.length}</div>
          <p class="guided-question">${convertMathInText(currentQuestion.question)}</p>
          <div class="input-section">
            <input type="text" id="step2-answer" class="step2-input-large" placeholder="답을 입력하세요 (예: 800x, x + y = 15)" value="${step2Answers[currentSubStep] || ''}" 
                   onkeypress="if(event.key==='Enter') document.querySelector('[data-action=check-step2-sub]').click()">
          </div>
          <div style="display: flex; gap: 10px; margin-top: 15px;">
            ${currentSubStep > 0 ? `<button class="btn btn-secondary" data-action="step2-prev">이전</button>` : ''}
            <button class="btn btn-primary" data-action="check-step2-sub">확인하기</button>
          </div>
          ${(step2Answers[currentSubStep] && currentState.step2AnswersShown?.[currentSubStep]) ? `
            <div class="answer-explanation">
              <p><strong>정답:</strong> <span class="math-inline">${renderEquation(currentQuestion.answer)}</span></p>
              <p>${convertMathInText(currentQuestion.explanation)}</p>
            </div>
          ` : ''}
        </div>
        
        <button class="btn btn-help" data-action="help-step2" style="margin-top: 20px;">💬 도와줘</button>
        ${currentState.showHelp && currentState.currentStep === 'step2' ? renderHelpStep2(problem) : ''}
      </div>
    </div>
  `
}

function renderStep3(problem) {
  const userVars = currentState.userAnswers.variables || []
  const userEqs = currentState.userAnswers.equations || []
  const methods = problem.steps.step3.methods || []
  const selectedMethod = currentState.selectedMethod
  const step3SubStep = currentState.step3SubStep || 0
  const step3Answers = currentState.step3Answers || {}
  
  // 방법 선택 화면 (selectedMethod가 null 또는 undefined일 때만)
  if (selectedMethod === null || selectedMethod === undefined) {
    return `
      <div class="container">
        <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
        <div class="progress-bar">
          <div class="progress-step completed">1단계</div>
          <div class="progress-step completed">2단계</div>
          <div class="progress-step active">3단계</div>
          <div class="progress-step">4단계</div>
        </div>
        <div class="problem-card">
          <h2>3단계: 풀이 방법 선택</h2>
          <p class="problem-text">${problem.question}</p>
          <div class="equations-display">
            <p>✓ ${userEqs[0]?.desc || problem.equations[0].description}: <strong><span class="math-inline">${renderEquation(userEqs[0]?.eq || problem.equations[0].equation)}</span></strong></p>
            <p>✓ ${userEqs[1]?.desc || problem.equations[1].description}: <strong><span class="math-inline">${renderEquation(userEqs[1]?.eq || problem.equations[1].equation)}</span></strong></p>
          </div>
          <div class="instruction">
            <p>💡 연립방정식을 풀 수 있는 방법이 두 가지 있어요! 어떤 방법이 더 적합할까요?</p>
            <button class="btn-link" data-action="ask-concept" data-concept="대입법">대입법이 뭐예요?</button>
            <button class="btn-link" data-action="ask-concept" data-concept="가감법">가감법이 뭐예요?</button>
          </div>
          <div class="method-selection">
            ${methods.map((method, idx) => `
              <div class="method-card-selectable" data-method="${idx}">
                <h3>${method.name}</h3>
                <div class="recommendation ${idx === 0 ? 'recommended' : ''}">
                  <strong>${idx === 0 ? '⭐ 추천' : ''}</strong>
                  <p>${method.recommendation || ''}</p>
                  <p class="reason">💡 ${method.reason || ''}</p>
                </div>
                <button class="btn btn-primary" data-action="select-method" data-method="${idx}" onclick="event.stopPropagation(); return false;">이 방법으로 풀기</button>
              </div>
            `).join('')}
          </div>
          <button class="btn btn-help" data-action="help-step3" style="margin-top: 20px;">💬 도와줘</button>
          ${currentState.showHelp && currentState.currentStep === 'step3' ? renderHelpStep3(problem) : ''}
        </div>
      </div>
    `
  }
  
  // 선택한 방법으로 단계별 풀이
  console.log('renderStep3 - 단계별 풀이 진입:', { 
    selectedMethod, 
    step3SubStep, 
    methodsLength: methods?.length,
    methods: methods?.map(m => m?.name),
    selectedMethodType: typeof selectedMethod
  })
  
  if (!methods || methods.length === 0) {
    console.error('renderStep3: methods가 없습니다.', { problem, methods })
    return `
      <div class="container">
        <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
        <div class="problem-card">
          <h2>오류</h2>
          <p>풀이 방법 정보를 찾을 수 없습니다. 페이지를 새로고침해주세요.</p>
        </div>
      </div>
    `
  }
  
  // selectedMethod가 0일 수 있으므로 명시적으로 null/undefined 체크
  if (selectedMethod === null || selectedMethod === undefined) {
    console.log('renderStep3: selectedMethod가 null/undefined입니다. 방법 선택 화면으로 리턴')
    // 위에서 이미 방법 선택 화면을 반환했으므로 여기서는 도달하지 않음
    return ''
  }
  
  if (selectedMethod < 0 || selectedMethod >= methods.length) {
    console.error('renderStep3: selectedMethod 인덱스가 범위를 벗어났습니다.', { 
      selectedMethod, 
      methodsLength: methods.length 
    })
    // 방법 선택 화면으로 리셋
    currentState.selectedMethod = null
    currentState.step3SubStep = 0
    updateApp()
    return ''
  }
  
  const method = methods[selectedMethod]
  
  if (!method) {
    console.error('renderStep3: 선택한 방법을 찾을 수 없습니다.', { selectedMethod, methods })
    // 방법 선택 화면으로 리셋
    currentState.selectedMethod = null
    currentState.step3SubStep = 0
    updateApp()
    return ''
  }
  
  if (!method.steps || !Array.isArray(method.steps) || method.steps.length === 0) {
    console.error('renderStep3: method.steps가 없거나 유효하지 않습니다.', { 
      method, 
      methodName: method.name,
      steps: method.steps 
    })
    return `
      <div class="container">
        <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
        <div class="problem-card">
          <h2>오류</h2>
          <p>풀이 단계 정보를 찾을 수 없습니다. 페이지를 새로고침해주세요.</p>
        </div>
      </div>
    `
  }
  
  console.log('renderStep3 - method 정보 확인:', { 
    methodName: method.name, 
    stepsLength: method.steps.length, 
    step3SubStep,
    currentStepExists: !!method.steps[step3SubStep]
  })
  
  const currentStep = method.steps[step3SubStep]
  
  if (!currentStep) {
    // 모든 단계 완료 - 최종 답 입력
    return `
      <div class="container">
        <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
        <div class="progress-bar">
          <div class="progress-step completed">1단계</div>
          <div class="progress-step completed">2단계</div>
          <div class="progress-step completed">3단계</div>
          <div class="progress-step active">3-${step3SubStep + 1}단계</div>
        </div>
        <div class="problem-card">
          <h2>3단계: 최종 답 입력</h2>
          <p class="problem-text">${problem.question}</p>
          <div class="equations-display">
            <p>✓ ${userEqs[0]?.desc || ''}: <span class="math-inline">${renderEquation(userEqs[0]?.eq || '')}</span></p>
            <p>✓ ${userEqs[1]?.desc || ''}: <span class="math-inline">${renderEquation(userEqs[1]?.eq || '')}</span></p>
          </div>
          <div class="instruction">
            <p>💡 단계별로 계산한 결과를 바탕으로 x와 y 값을 구하세요!</p>
          </div>
          <div class="input-section">
            <label>x 값과 y 값을 구하세요:</label>
            <div class="solution-input">
              <input type="number" id="sol-x" placeholder="x 값" value="">
              <input type="number" id="sol-y" placeholder="y 값" value="">
            </div>
            <button class="btn btn-primary" data-action="check-step3">확인하기</button>
          </div>
          <div style="display: flex; gap: 10px; margin-top: 15px;">
            <button class="btn btn-secondary" data-action="step3-back">이전 단계로</button>
            <button class="btn btn-help" data-action="help-step3">💬 도와줘</button>
          </div>
          ${currentState.showHelp && currentState.currentStep === 'step3' ? renderHelpStep3(problem) : ''}
        </div>
      </div>
    `
  }
  
  // 단계별 풀이 화면
  return `
    <div class="container">
      <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
      <div class="progress-bar">
        <div class="progress-step completed">1단계</div>
        <div class="progress-step completed">2단계</div>
        <div class="progress-step active">3단계 (${step3SubStep + 1}/${method.steps.length})</div>
        <div class="progress-step">4단계</div>
      </div>
      <div class="problem-card">
        <h2>3단계: ${method.name}으로 풀기</h2>
        <p class="problem-text">${problem.question}</p>
        <div class="equations-display">
          <p>✓ ${userEqs[0]?.desc || ''}: <strong>${userEqs[0]?.eq || problem.equations[0].equation}</strong></p>
          <p>✓ ${userEqs[1]?.desc || ''}: <strong>${userEqs[1]?.eq || problem.equations[1].equation}</strong></p>
        </div>
        
        ${method.name === '가감법' && step3SubStep > 0 && step3Answers[step3SubStep - 1] ? `
        <div class="previous-step-equation" style="margin: 20px 0; padding: 15px; background: #f0f4ff; border-radius: 8px; border-left: 4px solid #667eea;">
          <p style="margin: 0; font-weight: bold; color: #667eea; margin-bottom: 8px;">📝 이전 단계에서 변형한 식:</p>
          <p style="margin: 0; font-size: 1.1em;"><strong><span class="math-inline">${renderEquation(step3Answers[step3SubStep - 1])}</span></strong></p>
        </div>
        ` : ''}
        
        <div class="guided-question-card">
          <div class="question-number">단계 ${step3SubStep + 1}/${method.steps.length}</div>
          <p class="guided-question">${convertMathInText(currentStep.question)}</p>
          <div class="input-section">
            <input type="text" id="step3-answer" class="step2-input-large" placeholder="답을 입력하세요 (예: x = 15 - y)" value="${step3Answers[step3SubStep] || ''}"
                   onkeypress="if(event.key==='Enter') document.querySelector('[data-action=check-step3-sub]').click()">
          </div>
          <div style="display: flex; gap: 10px; margin-top: 15px;">
            ${step3SubStep > 0 ? `<button class="btn btn-secondary" data-action="step3-prev">이전</button>` : ''}
            <button class="btn btn-primary" data-action="check-step3-sub">확인하기</button>
          </div>
          ${step3Answers[step3SubStep] ? `
            <div class="answer-explanation">
              <p><strong>정답:</strong> <span class="math-inline">${renderEquation(currentStep.answer)}</span></p>
              <p>${convertMathInText(currentStep.explanation)}</p>
            </div>
          ` : ''}
        </div>
        
        <button class="btn btn-help" data-action="help-step3" style="margin-top: 20px;">💬 도와줘</button>
        ${currentState.showHelp && currentState.currentStep === 'step3' ? renderHelpStep3(problem) : ''}
      </div>
    </div>
  `
}

function renderStep4(problem) {
  const userVars = currentState.userAnswers.variables || []
  const userEqs = currentState.userAnswers.equations || []
  const solution = currentState.userAnswers.solution || {}
  const selectedMethod = currentState.selectedMethod
  const step3Answers = currentState.step3Answers || {}
  const methods = problem.steps?.step3?.methods || []
  
  // 선택한 방법으로 풀이 과정 정리
  let solutionSteps = ''
  
  if (selectedMethod !== null && selectedMethod !== undefined && methods[selectedMethod]) {
    const method = methods[selectedMethod]
    solutionSteps = `<p><strong>사용한 풀이 방법: ${method.name}</strong></p>`
    solutionSteps += '<div style="margin-top: 15px;">'
    
    // 각 단계별 풀이 표시
    method.steps.forEach((step, idx) => {
      const userAnswer = step3Answers[idx]
      if (userAnswer) {
        solutionSteps += `<div style="margin-bottom: 15px; padding: 10px; background: #f5f5f5; border-radius: 5px;">`
        solutionSteps += `<p style="margin: 0; font-weight: bold; color: #667eea;">${idx + 1}단계: ${step.question}</p>`
        solutionSteps += `<p style="margin: 5px 0 0 0;">${userAnswer}</p>`
        solutionSteps += `</div>`
      }
    })
    
    solutionSteps += '</div>'
  } else {
    solutionSteps = '<p>풀이 과정 정보를 찾을 수 없습니다.</p>'
  }
  
  return `
    <div class="container">
      <h1>💪✨ 할수있다! 연립방정식의 활용</h1>
      <div class="progress-bar">
        <div class="progress-step completed">1단계</div>
        <div class="progress-step completed">2단계</div>
        <div class="progress-step completed">3단계</div>
        <div class="progress-step active">4단계</div>
      </div>
      <div class="problem-card">
        <h2>4단계: 최종 답 확인</h2>
        <p class="problem-text">${problem.question}</p>
        
        <!-- 미지수 부분 -->
        <div class="summary-section">
          <h3 class="section-title">📌 미지수 설정</h3>
          <div class="section-content">
            <p><strong>${userVars[0]}</strong>를 <strong><span class="math-inline">${renderLatex('x')}</span></strong>로,</p>
            <p><strong>${userVars[1]}</strong>를 <strong><span class="math-inline">${renderLatex('y')}</span></strong>로 놓았습니다.</p>
          </div>
        </div>
        
        <!-- 연립방정식 부분 -->
        <div class="summary-section">
          <h3 class="section-title">📐 연립방정식</h3>
          <div class="section-content">
            <div class="equation-display">
              <p>${userEqs[0]?.desc || problem.equations[0].description}: <strong><span class="math-inline">${renderEquation(userEqs[0]?.eq || problem.equations[0].equation)}</span></strong></p>
              <p>${userEqs[1]?.desc || problem.equations[1].description}: <strong><span class="math-inline">${renderEquation(userEqs[1]?.eq || problem.equations[1].equation)}</span></strong></p>
            </div>
          </div>
        </div>
        
        <!-- 방정식 풀이 부분 -->
        <div class="summary-section">
          <h3 class="section-title">🧮 방정식 풀이</h3>
          <div class="section-content">
            <div class="solution-display">
              <p>${solutionSteps}</p>
            </div>
          </div>
        </div>
        
        <!-- 최종 답 -->
        <div class="final-answer-section">
          <h3 class="section-title">✅ 최종 답</h3>
          <div class="final-answer">
            <p><strong>${userVars[0]}: <span class="math-inline">${renderLatex(`x = ${solution.x}`)}</span>${userVars[0].includes('개수') || userVars[0].includes('개') ? '개' : userVars[0].includes('가격') || userVars[0].includes('원') ? '원' : ''}</strong></p>
            <p><strong>${userVars[1]}: <span class="math-inline">${renderLatex(`y = ${solution.y}`)}</span>${userVars[1].includes('개수') || userVars[1].includes('개') ? '개' : userVars[1].includes('가격') || userVars[1].includes('원') ? '원' : ''}</strong></p>
          </div>
          <div class="feedback positive">
            <p>🎉 정말 잘했어요! 단계별로 차근차근 풀어서 답을 찾았네요!</p>
          </div>
        </div>
        
        <div style="margin-top: 30px;">
          <button class="btn btn-primary" data-action="complete">다음 문제로</button>
          <button class="btn btn-secondary" data-action="restart">다시 풀어보기</button>
        </div>
      </div>
    </div>
  `
}

function renderComplete(problem) {
  return `
    <div class="container">
      <div class="complete-card">
        <h1>🎉 완벽해요!</h1>
        <p>문제를 모두 푸셨네요! 정말 수고하셨어요!</p>
        ${currentState.currentProblemIndex < problems.length - 1 ? `
          <button class="btn btn-primary" data-action="next-problem">다음 문제 풀기</button>
        ` : `
          <p>모든 문제를 완료하셨어요! 🎊</p>
        `}
        <button class="btn btn-secondary" data-action="restart-all">처음부터 다시 시작</button>
      </div>
    </div>
  `
}

function renderConceptExplanation(concept) {
  const explanation = conceptExplanations[concept] || "죄송해요, 해당 개념에 대한 설명을 찾을 수 없어요."
  return `
    <div class="container">
      <div class="concept-card">
        <h1>📖 개념 설명: ${concept}</h1>
        <div class="concept-content">
          <p>${convertMathInText(explanation)}</p>
        </div>
        <button class="btn btn-primary" data-action="back-to-problem">문제로 돌아가기</button>
      </div>
  </div>
`
}

// 도와줘 유도 질문 렌더링 함수들
function renderHelpStep1(problem) {
  const correctVars = problem.variables
  return `
    <div class="help-modal">
      <div class="help-header">
        <h3>💡 1단계 도와줘 - 미지수 찾기</h3>
        <button class="btn-close" data-action="close-help">&times;</button>
      </div>
      <div class="help-content">
        <p class="help-question">📌 문제를 다시 읽어볼까요?</p>
        <p class="help-text">문제에서 <strong>"구하시오"</strong> 또는 <strong>"구하세요"</strong>라는 말이 나오는 부분을 찾아보세요!</p>
        
        <div class="help-guide">
          <p class="help-question">🤔 어떤 것을 구해야 하나요?</p>
          <ul class="help-list">
            <li>문제에서 <strong>"몇 개"</strong>, <strong>"몇 명"</strong>, <strong>"얼마"</strong> 같은 표현이 있나요?</li>
            <li>이런 표현 뒤에 오는 것이 구해야 할 것입니다!</li>
          </ul>
        </div>
        
        <div class="help-guide">
          <p class="help-question">💡 예시를 보여줄게요!</p>
          <div class="help-example">
            <p>문제: "사과와 배를 합쳐서 15개를 샀습니다. 사과는 몇 개, 배는 몇 개를 샀을까요?"</p>
            <p>→ 여기서 구해야 하는 것: <strong>"사과의 개수"</strong>와 <strong>"배의 개수"</strong></p>
          </div>
        </div>
        
        <div class="help-guide">
          <p class="help-question">🎯 이 문제에서는?</p>
          <p class="help-hint">힌트: ${correctVars[0]}와 ${correctVars[1]}를 구해야 해요!</p>
        </div>
        
        <button class="btn btn-primary" data-action="close-help">알겠어요!</button>
      </div>
    </div>
  `
}

function renderHelpStep2(problem) {
  const userVars = currentState.userAnswers.variables || []
  const correctEqs = problem.equations
  return `
    <div class="help-modal">
      <div class="help-header">
        <h3>💡 2단계 도와줘 - 식 만들기</h3>
        <button class="btn-close" data-action="close-help">&times;</button>
      </div>
      <div class="help-content">
        <p class="help-question">📌 문제의 조건을 찾아볼까요?</p>
        <p class="help-text">연립방정식을 만들려면 <strong>두 개의 조건</strong>이 필요해요!</p>
        
        <div class="help-guide">
          <p class="help-question">🤔 첫 번째 식을 어떻게 만들까요?</p>
          <div class="help-example">
            <p>문제에서 <strong>"합하면"</strong>, <strong>"더하면"</strong>, <strong>"총"</strong> 같은 단어를 찾아보세요!</p>
            <p>이런 단어가 있으면 <strong>x + y = 숫자</strong> 형태의 식을 만들 수 있어요.</p>
            <p class="help-hint">예: "사과와 배를 합쳐서 15개" → <strong>x + y = 15</strong></p>
          </div>
        </div>
        
        <div class="help-guide">
          <p class="help-question">🤔 두 번째 식을 어떻게 만들까요?</p>
          <div class="help-example">
            <p>문제에서 <strong>금액, 가격, 차이, 배수</strong> 같은 정보를 찾아보세요!</p>
            <p>예를 들어:</p>
            <ul class="help-list">
              <li>"총 금액이 15200원" → <strong>800x + 1200y = 15200</strong></li>
              <li>"A가 B보다 3살 많다" → <strong>x = y + 3</strong></li>
              <li>"A는 B의 2배" → <strong>x = 2y</strong></li>
            </ul>
          </div>
        </div>
        
        <div class="help-guide">
          <p class="help-question">🎯 이 문제의 힌트</p>
          <div class="help-example">
            <p>첫 번째 식: ${correctEqs[0].description}</p>
            <p>두 번째 식: ${correctEqs[1].description}</p>
            <p class="help-hint">각 조건을 식으로 표현해보세요!</p>
          </div>
        </div>
        
        <div class="help-guide">
          <p class="help-question">📝 미지수 확인</p>
          <p>현재 설정한 미지수: <strong>${userVars[0]} = <span class="math-inline">${renderLatex('x')}</span></strong>, <strong>${userVars[1]} = <span class="math-inline">${renderLatex('y')}</span></strong></p>
          <p>이 x와 y를 이용해서 식을 만들어보세요!</p>
        </div>
        
        <button class="btn btn-primary" data-action="close-help">알겠어요!</button>
      </div>
    </div>
  `
}

function renderHelpStep3(problem) {
  const userEqs = currentState.userAnswers.equations || []
  const solution = problem.solution
  return `
    <div class="help-modal">
      <div class="help-header">
        <h3>💡 3단계 도와줘 - 연립방정식 풀기</h3>
        <button class="btn-close" data-action="close-help">&times;</button>
      </div>
      <div class="help-content">
        <p class="help-question">📐 현재 연립방정식</p>
        <div class="help-equation-box">
          <p>${userEqs[0]?.eq || problem.equations[0].equation}</p>
          <p>${userEqs[1]?.eq || problem.equations[1].equation}</p>
        </div>
        
        <div class="help-guide">
          <p class="help-question">🎯 대입법으로 풀어볼까요?</p>
          <div class="help-steps">
            <p><strong>1단계:</strong> 한 방정식에서 한 미지수를 다른 미지수로 표현하기</p>
            <div class="help-example">
              <p>예: x + y = 15 에서</p>
              <p>→ x = 15 - y (또는 y = 15 - x)</p>
            </div>
            
            <p style="margin-top: 15px;"><strong>2단계:</strong> 구한 식을 다른 방정식에 대입하기</p>
            <div class="help-example">
              <p>예: x = 15 - y를 800x + 1200y = 15200에 대입</p>
              <p>→ 800(15 - y) + 1200y = 15200</p>
            </div>
            
            <p style="margin-top: 15px;"><strong>3단계:</strong> 하나의 미지수 값을 구하기</p>
            <div class="help-example">
              <p>→ 12000 - 800y + 1200y = 15200</p>
              <p>→ 400y = 3200</p>
              <p>→ <strong>y = 8</strong></p>
            </div>
            
            <p style="margin-top: 15px;"><strong>4단계:</strong> 구한 값을 다른 식에 대입하여 다른 미지수 구하기</p>
            <div class="help-example">
              <p>→ x = 15 - 8</p>
              <p>→ <strong>x = 7</strong></p>
            </div>
          </div>
        </div>
        
        <div class="help-guide">
          <p class="help-question">✅ 답 확인하기</p>
          <p>구한 답을 원래 방정식에 대입해서 확인해보세요!</p>
          <p class="help-hint">정답: x = ${solution.x}, y = ${solution.y}</p>
          <p>이 값들을 위의 연립방정식에 대입하면 등식이 성립하는지 확인할 수 있어요!</p>
        </div>
        
        <div class="help-guide">
          <p class="help-question">💡 다른 방법이 궁금하다면?</p>
          <p>"풀이 방법 보기" 버튼을 클릭하면 더 자세한 설명을 볼 수 있어요!</p>
        </div>
        
        <button class="btn btn-primary" data-action="close-help">알겠어요!</button>
      </div>
    </div>
  `
}

// 이벤트 핸들러
function attachEventListeners() {
  // 버튼 이벤트
  document.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', handleAction)
  })
}

function handleAction(e) {
  // 이벤트 전파 중지
  e.stopPropagation()
  
  // 실제 클릭된 요소 찾기 (버튼 내부의 텍스트 등을 클릭했을 경우)
  let target = e.target
  while (target && !target.hasAttribute('data-action')) {
    target = target.parentElement
  }
  
  if (!target) {
    console.error('handleAction: data-action 속성을 가진 요소를 찾을 수 없습니다.', e.target)
    return
  }
  
  const action = target.getAttribute('data-action')
  const problem = problems[currentState.currentProblemIndex]
  
  console.log('handleAction 호출:', { action, target, originalTarget: e.target })
  
  switch (action) {
    case 'start':
      currentState.currentStep = 'step1'
      currentState.hintShown = false
      currentState.showHelp = false
      currentState.step2SubStep = 0
      currentState.wrongEquations = []
      currentState.step2WrongInputs = {}
      currentState.selectedMethod = null
      currentState.step3SubStep = 0
      currentState.step3Answers = {}
      currentState.userAnswers = { variables: [], equations: [], solution: {}, step2Answers: [] }
      updateApp()
      break
      
    case 'check-step1':
      checkStep1(problem)
      break
      
    case 'hint-step1':
      currentState.hintShown = true
      updateApp()
      break
      
    case 'check-step2':
      checkStep2(problem)
      break
      
    case 'check-step2-sub':
      checkStep2Sub(problem)
      break
      
    case 'step2-prev':
      if (currentState.step2SubStep > 0) {
        currentState.step2SubStep--
        updateApp()
      }
      break
      
    case 'step2-back':
      if (currentState.step2SubStep > 0) {
        currentState.step2SubStep = 0
        updateApp()
      }
      break
      
    case 'hint-step2':
      currentState.hintShown = true
      updateApp()
      break
      
    case 'check-step3':
      checkStep3(problem)
      break
      
    case 'select-method':
      // data-method 속성 찾기
      let methodIdxAttr = target.getAttribute('data-method')
      
      // 부모 요소에서도 찾기
      if (!methodIdxAttr) {
        let parent = target.parentElement
        while (parent && !methodIdxAttr) {
          methodIdxAttr = parent.getAttribute('data-method')
          parent = parent.parentElement
        }
      }
      
      console.log('방법 선택 버튼 클릭:', { methodIdxAttr, target, originalTarget: e.target })
      
      if (!methodIdxAttr) {
        console.error('방법 선택 오류: data-method 속성을 찾을 수 없습니다', { target, e_target: e.target })
        showFeedback('방법 선택 오류가 발생했습니다.', 'error')
        return
      }
      
      const methodIdx = parseInt(methodIdxAttr)
      console.log('방법 선택:', { methodIdx, problem, methods: problem?.steps?.step3?.methods })
      
      if (isNaN(methodIdx) || methodIdx === null || methodIdx === undefined) {
        console.error('방법 선택 오류: 잘못된 인덱스', { methodIdxAttr, methodIdx })
        showFeedback('방법 선택 오류가 발생했습니다.', 'error')
        return
      }
      
      const methods = problem?.steps?.step3?.methods || []
      if (!methods || methods.length === 0) {
        console.error('방법 선택 오류: methods가 없습니다', { problem, step3: problem?.steps?.step3 })
        showFeedback('풀이 방법 정보를 찾을 수 없습니다.', 'error')
        return
      }
      
      if (methodIdx < 0 || methodIdx >= methods.length) {
        console.error('방법 선택 오류: 인덱스 범위 초과', { methodIdx, methodsLength: methods.length, methods })
        showFeedback('잘못된 방법 선택입니다.', 'error')
        return
      }
      
      const selectedMethodInfo = methods[methodIdx]
      console.log('선택한 방법 정보:', { 
        methodIdx, 
        methodName: selectedMethodInfo?.name, 
        stepsLength: selectedMethodInfo?.steps?.length 
      })
      
      currentState.selectedMethod = methodIdx
      currentState.step3SubStep = 0
      currentState.step3Answers = {}
      console.log('방법 선택 완료, 상태 업데이트:', { 
        selectedMethod: currentState.selectedMethod, 
        step3SubStep: currentState.step3SubStep,
        currentStep: currentState.currentStep
      })
      
      updateApp()
      
      console.log('업데이트 후 상태 확인:', { 
        selectedMethod: currentState.selectedMethod, 
        step3SubStep: currentState.step3SubStep 
      })
      break
      
    case 'check-step3-sub':
      checkStep3Sub(problem)
      break
      
    case 'step3-prev':
      if (currentState.step3SubStep > 0) {
        currentState.step3SubStep--
        updateApp()
      }
      break
      
    case 'step3-back':
      if (currentState.step3SubStep > 0) {
        currentState.step3SubStep = 0
        updateApp()
      }
      break
      
    case 'show-solution':
      currentState.showSolution = true
      updateApp()
      break
      
    case 'complete':
      currentState.currentStep = 'complete'
      updateApp()
      break
      
    case 'next-problem':
      if (currentState.currentProblemIndex < problems.length - 1) {
        currentState.currentProblemIndex++
        currentState.currentStep = 'intro'
        currentState.step2SubStep = 0
        currentState.wrongEquations = []
        currentState.step2WrongInputs = {}
        currentState.selectedMethod = null
        currentState.step3SubStep = 0
        currentState.step3Answers = {}
        currentState.userAnswers = { variables: [], equations: [], solution: {}, step2Answers: [] }
        currentState.hintShown = false
        currentState.showSolution = false
        currentState.showHelp = false
        updateApp()
      }
      break
      
    case 'prev-problem':
      if (currentState.currentProblemIndex > 0) {
        currentState.currentProblemIndex--
        currentState.currentStep = 'intro'
        currentState.step2SubStep = 0
        currentState.wrongEquations = []
        currentState.step2WrongInputs = {}
        currentState.selectedMethod = null
        currentState.step3SubStep = 0
        currentState.step3Answers = {}
        currentState.userAnswers = { variables: [], equations: [], solution: {}, step2Answers: [] }
        currentState.hintShown = false
        currentState.showSolution = false
        currentState.showHelp = false
        updateApp()
      }
      break
      
    case 'restart':
      currentState.currentStep = 'intro'
      currentState.step2SubStep = 0
      currentState.wrongEquations = []
      currentState.step2WrongInputs = {}
      currentState.selectedMethod = null
      currentState.step3SubStep = 0
      currentState.step3Answers = {}
      currentState.userAnswers = { variables: [], equations: [], solution: {}, step2Answers: [] }
      currentState.hintShown = false
      currentState.showSolution = false
      currentState.showHelp = false
      updateApp()
      break
      
    case 'restart-all':
      currentState.currentProblemIndex = 0
      currentState.currentStep = 'intro'
      currentState.step2SubStep = 0
      currentState.wrongEquations = []
      currentState.step2WrongInputs = {}
      currentState.selectedMethod = null
      currentState.step3SubStep = 0
      currentState.step3Answers = {}
      currentState.userAnswers = { variables: [], equations: [], solution: {}, step2Answers: [] }
      currentState.hintShown = false
      currentState.showSolution = false
      currentState.showHelp = false
      updateApp()
      break
      
    case 'ask-concept':
      const concept = e.target.getAttribute('data-concept')
      // 현재 단계를 이전 단계로 저장
      currentState.previousStep = currentState.currentStep
      currentState.showConcept = concept
      updateApp()
      break
      
    case 'back-to-problem':
      // 저장된 이전 단계로 복원
      currentState.showConcept = null
      currentState.currentStep = currentState.previousStep
      updateApp()
      break
      
    case 'help-step1':
    case 'help-step2':
    case 'help-step3':
      currentState.showHelp = true
      updateApp()
      break
      
    case 'close-help':
      currentState.showHelp = false
      updateApp()
      break
  }
}

function checkStep1(problem) {
  const var1 = document.getElementById('var1').value.trim()
  const var2 = document.getElementById('var2').value.trim()
  
  if (!var1 || !var2) {
    showFeedback('두 개의 미지수를 모두 입력해주세요!', 'error')
    return
  }
  
  // 미지수가 올바른지 확인 (더 엄격하게 검증)
  const correctVars = problem.variables
  const userVars = [var1, var2]
  
  // 키워드 기반으로 확인
  const var1Keywords = extractKeywords(var1)
  const var2Keywords = extractKeywords(var2)
  const correctVar1Keywords = extractKeywords(correctVars[0])
  const correctVar2Keywords = extractKeywords(correctVars[1])
  
  // 정확한 매칭 확인 함수
  function isExactMatch(userVar, correctVar) {
    const userLower = userVar.toLowerCase().trim()
    const correctLower = correctVar.toLowerCase().trim()
    
    // 정확히 일치
    if (userLower === correctLower) return true
    
    // 정확히 포함 (예: "사과의 개수"와 "사과의 개수" 또는 "사과 개수")
    if (userLower.includes(correctLower) || correctLower.includes(userLower)) {
      // 너무 짧은 단어는 제외 (예: "개"만으로는 매칭 안됨)
      if (correctLower.length >= 3 && userLower.length >= 3) {
        return true
      }
    }
    
    return false
  }
  
  // 키워드 기반 유사도 계산 (더 엄격하게)
  function calculateSimilarity(keywords1, keywords2) {
    if (keywords1.length === 0 || keywords2.length === 0) return 0
    
    // 중요한 키워드만 필터링 (1글자 제외)
    const important1 = keywords1.filter(k => k.length > 1)
    const important2 = keywords2.filter(k => k.length > 1)
    
    if (important1.length === 0 || important2.length === 0) return 0
    
    // 공통 키워드 개수
    const common = important1.filter(k => important2.includes(k)).length
    
    // 최소 2개 이상의 중요한 키워드가 일치해야 함
    if (common < 2) return 0
    
    // 유사도 = 공통 키워드 / 평균 키워드 수
    const avgLength = (important1.length + important2.length) / 2
    return common / avgLength
  }
  
  // 경우 1: 순서대로 매칭 (var1 -> correctVar1, var2 -> correctVar2)
  const exactMatch1_var1 = isExactMatch(var1, correctVars[0])
  const exactMatch1_var2 = isExactMatch(var2, correctVars[1])
  const similarity1_var1 = calculateSimilarity(var1Keywords, correctVar1Keywords)
  const similarity1_var2 = calculateSimilarity(var2Keywords, correctVar2Keywords)
  
  // 경우 2: 순서 바뀐 매칭 (var1 -> correctVar2, var2 -> correctVar1)
  const exactMatch2_var1 = isExactMatch(var1, correctVars[1])
  const exactMatch2_var2 = isExactMatch(var2, correctVars[0])
  const similarity2_var1 = calculateSimilarity(var1Keywords, correctVar2Keywords)
  const similarity2_var2 = calculateSimilarity(var2Keywords, correctVar1Keywords)
  
  // 정확한 매칭이 있으면 우선
  const match1_exact = exactMatch1_var1 && exactMatch1_var2
  const match2_exact = exactMatch2_var1 && exactMatch2_var2
  
  let var1Match = false
  let var2Match = false
  let isOrderCorrect = true
  
  if (match1_exact) {
    // 경우 1이 정확히 일치
    var1Match = true
    var2Match = true
    isOrderCorrect = true
  } else if (match2_exact) {
    // 경우 2가 정확히 일치 (순서 바뀜)
    var1Match = true
    var2Match = true
    isOrderCorrect = false
  } else {
    // 유사도 기반 판단 (더 엄격한 기준)
    const threshold = 0.4 // 유사도 임계값을 높임
    
    const match1_score = (similarity1_var1 + similarity1_var2) / 2
    const match2_score = (similarity2_var1 + similarity2_var2) / 2
    
    if (match1_score >= threshold && similarity1_var1 >= 0.3 && similarity1_var2 >= 0.3) {
      var1Match = true
      var2Match = true
      isOrderCorrect = true
    } else if (match2_score >= threshold && similarity2_var1 >= 0.3 && similarity2_var2 >= 0.3) {
      var1Match = true
      var2Match = true
      isOrderCorrect = false
    }
  }
  
  if (var1Match && var2Match) {
    // 순서가 바뀌었으면 올바른 순서로 저장
    if (!isOrderCorrect) {
      currentState.userAnswers.variables = [var2, var1]
    } else {
      currentState.userAnswers.variables = userVars
    }
    currentState.currentStep = 'step2'
    currentState.step2SubStep = 0
    currentState.hintShown = false
    if (!currentState.userAnswers.step2Answers) {
      currentState.userAnswers.step2Answers = []
    }
    showFeedback('정말 잘 찾았어요! 👍 미지수를 제대로 찾으셨네요!', 'success')
    setTimeout(() => updateApp(), 1500)
  } else {
    // 상세한 피드백 제공
    let feedbackMessage = '❌ 다시 생각해보세요!\n\n'
    
    if (!var1Match && !var2Match) {
      feedbackMessage += '📚 중학교 1학년에서 배운 내용을 떠올려볼까요?\n'
      feedbackMessage += '미지수는 문제에서 구하려는 값을 문자(x, y)로 나타낸 거예요.\n\n'
      feedbackMessage += '💡 힌트: 문제를 다시 읽어보세요. "몇 개", "몇 명", "얼마" 같은 표현 뒤에 오는 것이 구해야 할 값이에요!\n\n'
      feedbackMessage += `이 문제에서는 "${correctVars[0]}"와 "${correctVars[1]}"을 구해야 해요.`
    } else if (!var1Match) {
      feedbackMessage += '📚 첫 번째 미지수를 다시 생각해보세요!\n\n'
      feedbackMessage += '💡 힌트: 문제에서 첫 번째로 구해야 하는 것은 무엇인가요?\n'
      feedbackMessage += `정답: "${correctVars[0]}"`
    } else {
      feedbackMessage += '📚 두 번째 미지수를 다시 생각해보세요!\n\n'
      feedbackMessage += '💡 힌트: 문제에서 두 번째로 구해야 하는 것은 무엇인가요?\n'
      feedbackMessage += `정답: "${correctVars[1]}"`
    }
    
    showDetailedFeedback(feedbackMessage, 'error')
    currentState.hintShown = true
    updateApp()
  }
}

function checkStep2Sub(problem) {
  const guidedQuestions = problem.steps.step2.guidedQuestions || []
  const currentSubStep = currentState.step2SubStep || 0
  const currentQuestion = guidedQuestions[currentSubStep]
  
  if (!currentQuestion) return
  
  const userAnswer = document.getElementById('step2-answer').value.trim()
  
  if (!userAnswer) {
    showFeedback('답을 입력해주세요!', 'error')
    return
  }
  
  // 엄격한 검증 (전역 함수 사용)
  // "보다 크다/작다" 같은 비교 관계식인지 확인
  const questionText = currentQuestion.question.toLowerCase()
  const isComparisonQuestion = questionText.includes('보다') && 
                               (questionText.includes('많') || questionText.includes('적') || 
                                questionText.includes('크') || questionText.includes('작'))
  
  let isValid = false
  if (isComparisonQuestion) {
    // 비교 관계식은 순서가 중요하므로 엄격하게 검증
    isValid = validateComparisonEquation(userAnswer, currentQuestion.answer)
  } else {
    // 일반 식은 기존 검증 사용
    isValid = validateExpression(userAnswer, currentQuestion.answer)
  }
  
  if (isValid) {
    
    // 답 저장 및 표시 플래그 설정
    if (!currentState.userAnswers.step2Answers) {
      currentState.userAnswers.step2Answers = []
    }
    if (!currentState.step2AnswersShown) {
      currentState.step2AnswersShown = {}
    }
    currentState.userAnswers.step2Answers[currentSubStep] = userAnswer
    currentState.step2AnswersShown[currentSubStep] = true // 정답일 때만 표시
    
    // 다음 질문으로
    if (currentSubStep < guidedQuestions.length - 1) {
      currentState.step2SubStep = currentSubStep + 1
      showFeedback('정확해요! 👍', 'success')
      setTimeout(() => updateApp(), 1000)
    } else {
      // 마지막 질문이면 최종 식 입력 화면으로
      currentState.step2SubStep = guidedQuestions.length
      showFeedback('훌륭해요! 🎉 이제 최종 식을 만들어볼까요?', 'success')
      setTimeout(() => updateApp(), 1500)
    }
  } else {
    // 틀렸을 때 상세한 피드백 제공 (피드백 모달에서만 답 표시)
    let feedbackMessage = '❌ 다시 생각해보세요!\n\n'
    
    // 질문 유형별로 피드백 제공
    const questionText = currentQuestion.question.toLowerCase()
    
    if (questionText.includes('가격') || questionText.includes('금액')) {
      feedbackMessage += '📚 중학교 1학년에서 배운 식을 떠올려볼까요?\n\n'
      feedbackMessage += '💡 생각해보기:\n'
      feedbackMessage += '- 개당 가격 × 개수 = 총 가격이에요!\n'
      feedbackMessage += '- 예: 사과가 개당 800원이고 x개를 사면 800 × x = 800x 원이에요.\n\n'
      feedbackMessage += `정답: ${currentQuestion.answer}\n`
      feedbackMessage += `설명: ${currentQuestion.explanation}`
    } else if (questionText.includes('총') || questionText.includes('합')) {
      feedbackMessage += '📚 중학교 1학년에서 배운 식을 떠올려볼까요?\n\n'
      feedbackMessage += '💡 생각해보기:\n'
      feedbackMessage += '- 여러 개를 합하면 더하기(+)를 사용해요!\n'
      feedbackMessage += '- 예: 사과 x개 + 배 y개 = x + y\n\n'
      feedbackMessage += `정답: ${currentQuestion.answer}\n`
      feedbackMessage += `설명: ${currentQuestion.explanation}`
    } else if (questionText.includes('배')) {
      feedbackMessage += '📚 중학교 1학년에서 배운 식을 떠올려볼까요?\n\n'
      feedbackMessage += '💡 생각해보기:\n'
      feedbackMessage += '- "몇 배"는 곱하기(×)를 의미해요!\n'
      feedbackMessage += '- 예: y의 2배 = 2 × y = 2y\n\n'
      feedbackMessage += `정답: ${currentQuestion.answer}\n`
      feedbackMessage += `설명: ${currentQuestion.explanation}`
    } else if (questionText.includes('작') || questionText.includes('적') || questionText.includes('차이')) {
      feedbackMessage += '📚 중학교 1학년에서 배운 식을 떠올려볼까요?\n\n'
      feedbackMessage += '💡 생각해보기:\n'
      feedbackMessage += '- "몇보다 작다"는 뺄셈(-)을 의미해요!\n'
      feedbackMessage += '- 예: x가 y보다 3이 작다 → x = y - 3\n\n'
      feedbackMessage += `정답: ${currentQuestion.answer}\n`
      feedbackMessage += `설명: ${currentQuestion.explanation}`
    } else if (questionText.includes('두 자리')) {
      feedbackMessage += '📚 중학교 1학년에서 배운 내용을 떠올려볼까요?\n\n'
      feedbackMessage += '💡 생각해보기:\n'
      feedbackMessage += '- 두 자리 수 = 십의 자리 숫자 × 10 + 일의 자리 숫자\n'
      feedbackMessage += '- 예: 십의 자리가 x, 일의 자리가 y면 → 10x + y\n\n'
      feedbackMessage += `정답: ${currentQuestion.answer}\n`
      feedbackMessage += `설명: ${currentQuestion.explanation}`
    } else {
      feedbackMessage += '📚 중학교 1학년에서 배운 식을 떠올려볼까요?\n\n'
      feedbackMessage += `정답: ${currentQuestion.answer}\n`
      feedbackMessage += `설명: ${currentQuestion.explanation}`
    }
    
    // 틀렸을 때는 답을 저장하지 않고 피드백 모달에서만 표시
    showDetailedFeedback(feedbackMessage, 'error')
    updateApp() // 화면 새로고침하여 입력값 유지
  }
}

function checkStep2(problem) {
  const eq1Desc = document.getElementById('eq1-desc').value.trim()
  const eq1 = document.getElementById('eq1').value.trim()
  const eq2Desc = document.getElementById('eq2-desc').value.trim()
  const eq2 = document.getElementById('eq2').value.trim()
  
  if (!eq1 || !eq2) {
    showFeedback('두 개의 식을 모두 입력해주세요!', 'error')
    return
  }
  
  // 식이 올바른지 엄격하게 확인
  const correctEqs = problem.equations
  
  // "보다 크다/작다" 같은 비교 관계식인지 확인
  const isComparisonEq1 = correctEqs[0].description.includes('차이') || 
                          correctEqs[0].description.includes('관계') ||
                          correctEqs[0].description.includes('보다')
  const isComparisonEq2 = correctEqs[1].description.includes('차이') || 
                          correctEqs[1].description.includes('관계') ||
                          correctEqs[1].description.includes('보다')
  
  // 각 식이 정확히 일치하는지 확인 (순서 고려)
  // 경우 1: 순서대로 매칭
  const match1_eq1 = isComparisonEq1 ? 
    validateComparisonEquation(eq1, correctEqs[0].equation) : 
    validateEquationStrict(eq1, correctEqs[0].equation)
  const match1_eq2 = isComparisonEq2 ? 
    validateComparisonEquation(eq2, correctEqs[1].equation) : 
    validateEquationStrict(eq2, correctEqs[1].equation)
  const match1 = match1_eq1 && match1_eq2
  
  // 경우 2: 순서 바뀐 매칭
  const match2_eq1 = isComparisonEq2 ? 
    validateComparisonEquation(eq1, correctEqs[1].equation) : 
    validateEquationStrict(eq1, correctEqs[1].equation)
  const match2_eq2 = isComparisonEq1 ? 
    validateComparisonEquation(eq2, correctEqs[0].equation) : 
    validateEquationStrict(eq2, correctEqs[0].equation)
  const match2 = match2_eq1 && match2_eq2
  
  // 최소 하나는 정확히 일치해야 함
  const eq1Match = match1_eq1 || match2_eq1
  const eq2Match = match1_eq2 || match2_eq2
  const bothMatch = match1 || match2
  
  if (bothMatch) {
    currentState.userAnswers.equations = [
      { desc: eq1Desc || correctEqs[0].description, eq: eq1 },
      { desc: eq2Desc || correctEqs[1].description, eq: eq2 }
    ]
    currentState.wrongEquations = []
    currentState.step2WrongInputs = {}
    currentState.selectedMethod = null
    currentState.step3SubStep = 0
    currentState.step3Answers = {}
    currentState.currentStep = 'step3'
    currentState.hintShown = false
    showFeedback('완벽해요! 🎉 식을 정확하게 만들었네요!', 'success')
    setTimeout(() => updateApp(), 1500)
  } else {
    // 틀린 식 정보 저장
    currentState.wrongEquations = []
    currentState.step2WrongInputs = {
      eq1: eq1,
      eq1Desc: eq1Desc,
      eq2: eq2,
      eq2Desc: eq2Desc
    }
    
    if (!match1_eq1 && !match2_eq1) {
      currentState.wrongEquations.push('eq1')
    }
    if (!match1_eq2 && !match2_eq2) {
      currentState.wrongEquations.push('eq2')
    }
    // 상세한 피드백 제공
    let feedbackMessage = '❌ 식을 다시 확인해보세요!\n\n'
    
    feedbackMessage += '📚 중학교 2학년에서 배운 연립방정식 만들기를 떠올려볼까요?\n\n'
    feedbackMessage += '💡 연립방정식을 만들 때는:\n'
    feedbackMessage += '1. 문제에서 두 개의 조건을 찾아야 해요!\n'
    feedbackMessage += '2. 각 조건을 식으로 표현하면 됩니다.\n\n'
    
    if (!eq1Match && !eq2Match) {
      feedbackMessage += '두 식 모두 다시 생각해보세요!\n\n'
      feedbackMessage += '📌 힌트:\n'
      feedbackMessage += `- 첫 번째 조건: ${correctEqs[0].description} → ${correctEqs[0].equation}\n`
      feedbackMessage += `- 두 번째 조건: ${correctEqs[1].description} → ${correctEqs[1].equation}\n\n`
      feedbackMessage += '문제를 다시 읽어보고 각 조건을 식으로 표현해보세요!'
    } else if (!eq1Match) {
      feedbackMessage += '첫 번째 식을 다시 확인해보세요!\n\n'
      feedbackMessage += `📌 첫 번째 조건: ${correctEqs[0].description}\n`
      feedbackMessage += `올바른 식: ${correctEqs[0].equation}\n\n`
      feedbackMessage += '문제에서 이 조건을 찾아서 식으로 표현해보세요!'
    } else {
      feedbackMessage += '두 번째 식을 다시 확인해보세요!\n\n'
      feedbackMessage += `📌 두 번째 조건: ${correctEqs[1].description}\n`
      feedbackMessage += `올바른 식: ${correctEqs[1].equation}\n\n`
      feedbackMessage += '문제에서 이 조건을 찾아서 식으로 표현해보세요!'
    }
    
    showDetailedFeedback(feedbackMessage, 'error')
    currentState.hintShown = true
    updateApp()
  }
}

function checkStep3Sub(problem) {
  // 문제 객체 확인
  if (!problem) {
    console.error('checkStep3Sub: problem이 undefined입니다.')
    showFeedback('문제 정보를 찾을 수 없습니다. 페이지를 새로고침해주세요.', 'error')
    return
  }
  
  const methods = problem.steps?.step3?.methods || []
  const selectedMethod = currentState.selectedMethod
  const step3SubStep = currentState.step3SubStep || 0
  
  console.log('checkStep3Sub 호출:', { 
    hasProblem: !!problem, 
    hasMethods: !!methods.length, 
    selectedMethod, 
    step3SubStep,
    methodsCount: methods.length 
  })
  
  if (selectedMethod === null || selectedMethod === undefined) {
    showFeedback('먼저 풀이 방법을 선택해주세요!', 'error')
    return
  }
  
  const method = methods[selectedMethod]
  
  if (!method || !method.steps || step3SubStep >= method.steps.length) {
    console.error('checkStep3Sub: 단계 정보 오류', { 
      hasMethod: !!method, 
      hasSteps: !!method?.steps, 
      step3SubStep, 
      stepsLength: method?.steps?.length 
    })
    showFeedback('단계 정보를 찾을 수 없습니다.', 'error')
    return
  }
  
  const currentStep = method.steps[step3SubStep]
  
  if (!currentStep) {
    console.error('checkStep3Sub: currentStep이 undefined', { step3SubStep, stepsLength: method.steps.length })
    showFeedback('현재 단계 정보를 찾을 수 없습니다.', 'error')
    return
  }
  
  const answerInput = document.getElementById('step3-answer')
  
  if (!answerInput) {
    console.error('checkStep3Sub: step3-answer 입력 필드를 찾을 수 없습니다.')
    showFeedback('입력 필드를 찾을 수 없습니다. 페이지를 새로고침해주세요.', 'error')
    setTimeout(() => updateApp(), 1000)
    return
  }
  
  const userAnswer = answerInput.value.trim()
  
  if (!userAnswer) {
    showFeedback('답을 입력해주세요!', 'error')
    return
  }
  
  console.log('checkStep3Sub - 검증 시작:', { 
    userAnswer, 
    correctAnswer: currentStep.answer, 
    step3SubStep, 
    methodName: method.name 
  })
  
  // 답 검증 (전역 함수 사용)
  const isValid = validateExpression(userAnswer, currentStep.answer)
  
  console.log('checkStep3Sub - 검증 결과:', isValid, { userAnswer, correctAnswer: currentStep.answer })
  
  if (isValid) {
    // 답 저장
    if (!currentState.step3Answers) {
      currentState.step3Answers = {}
    }
    currentState.step3Answers[step3SubStep] = userAnswer
    
    // AI 피드백 생성 (선택적)
    const useAIFeedback = OPENAI_API_KEY && OPENAI_API_KEY !== 'your_openai_api_key_here'
    let feedbackMsg = '정확해요! 👍 잘하고 있어요!'
    
    if (useAIFeedback) {
      generateAIFeedback(
        `3단계 - ${method.name} 단계 ${step3SubStep + 1}`,
        userAnswer,
        currentStep.answer,
        problem,
        { method: method.name, explanation: currentStep.explanation }
      ).then(aiFeedback => {
        if (aiFeedback) {
          // 긴 AI 피드백은 모달 형식으로 표시하고, 닫힐 때까지 다음 단계로 넘어가지 않음
          const proceedToNext = () => {
            // 다음 단계로
            if (step3SubStep < method.steps.length - 1) {
              currentState.step3SubStep = step3SubStep + 1
              updateApp()
            } else {
              // 마지막 단계면 최종 답 입력 화면으로
              currentState.step3SubStep = method.steps.length
              updateApp()
            }
          }
          showDetailedFeedback(aiFeedback, 'success', proceedToNext)
        } else {
          showFeedback(feedbackMsg, 'success')
          // 다음 단계로
          if (step3SubStep < method.steps.length - 1) {
            currentState.step3SubStep = step3SubStep + 1
            setTimeout(() => updateApp(), 1000)
          } else {
            currentState.step3SubStep = method.steps.length
            setTimeout(() => updateApp(), 1500)
          }
        }
      })
    } else {
      // AI 피드백 없을 때는 기본 동작
      showFeedback(feedbackMsg, 'success')
      // 다음 단계로
      if (step3SubStep < method.steps.length - 1) {
        currentState.step3SubStep = step3SubStep + 1
        setTimeout(() => updateApp(), 1000)
      } else {
        currentState.step3SubStep = method.steps.length
        setTimeout(() => updateApp(), 1500)
      }
    }
  } else {
    // 틀렸을 때 피드백
    let feedbackMessage = '❌ 다시 생각해보세요!\n\n'
    feedbackMessage += `📚 중학교 2학년에서 배운 ${methods[selectedMethod].name}을 떠올려볼까요?\n\n`
    
    // 등식의 성질 설명 추가
    feedbackMessage += '💡 등식의 성질을 기억하세요:\n'
    feedbackMessage += '- 등식의 양변에 같은 수를 더하거나 빼도 등식은 성립해요!\n'
    feedbackMessage += '- 등식의 양변에 같은 수를 곱하거나 나누어도 등식은 성립해요!\n'
    feedbackMessage += '- 항상 양변에 똑같이 변형해야 해요!\n\n'
    
    feedbackMessage += `정답: ${currentStep.answer}\n`
    feedbackMessage += `설명: ${currentStep.explanation}\n\n`
    feedbackMessage += '단계별로 차근차근 계산해보세요!'
    
    // AI 피드백 생성 (선택적)
    const useAIFeedback = OPENAI_API_KEY && OPENAI_API_KEY !== 'your_openai_api_key_here'
    if (useAIFeedback) {
      generateAIFeedback(
        `3단계 - ${method.name} 단계 ${step3SubStep + 1}`,
        userAnswer,
        currentStep.answer,
        problem,
        { method: method.name, explanation: currentStep.explanation }
      ).then(aiFeedback => {
        if (aiFeedback) {
          showDetailedFeedback(aiFeedback, 'error')
        } else {
          showDetailedFeedback(feedbackMessage, 'error')
        }
      })
    } else {
      showDetailedFeedback(feedbackMessage, 'error')
    }
    
    if (!currentState.step3Answers) {
      currentState.step3Answers = {}
    }
    currentState.step3Answers[step3SubStep] = userAnswer
    updateApp()
  }
}

function checkStep3(problem) {
  const solXInput = document.getElementById('sol-x').value.trim()
  const solYInput = document.getElementById('sol-y').value.trim()
  
  if (!solXInput || !solYInput) {
    showFeedback('x와 y 값을 모두 입력해주세요!', 'error')
    return
  }
  
  const solX = parseFloat(solXInput)
  const solY = parseFloat(solYInput)
  
  if (isNaN(solX) || isNaN(solY)) {
    showFeedback('x와 y 값을 숫자로 입력해주세요!', 'error')
    return
  }
  
  const correctSolution = problem.solution
  const userEqs = currentState.userAnswers.equations || []
  
  // 방정식에 실제로 대입해서 검증
  function evaluateEquation(equation, x, y) {
    try {
      // 방정식을 파싱하여 계산
      // 예: "x + y = 15" -> left: "x + y", right: "15"
      const parts = equation.split('=')
      if (parts.length !== 2) return false
      
      const left = parts[0].trim()
      const right = parts[1].trim()
      
      // 왼쪽 식을 파싱하여 계산
      // 패턴: 숫자*x, 숫자*y, x, y, +, - 등
      function parseExpression(expr) {
        let result = 0
        // 공백 제거
        expr = expr.replace(/\s+/g, '')
        
        // 첫 항이 음수로 시작할 수 있음
        if (expr[0] !== '+' && expr[0] !== '-') {
          expr = '+' + expr
        }
        
        // 항들을 분리 (+, - 기준)
        const terms = []
        let currentTerm = ''
        let sign = 1
        
        for (let i = 0; i < expr.length; i++) {
          const char = expr[i]
          if (char === '+' || char === '-') {
            if (currentTerm) {
              terms.push({ value: currentTerm, sign: sign })
              currentTerm = ''
            }
            sign = char === '+' ? 1 : -1
          } else {
            currentTerm += char
          }
        }
        if (currentTerm) {
          terms.push({ value: currentTerm, sign: sign })
        }
        
        // 각 항 계산
        for (const term of terms) {
          const val = term.value
          let termValue = 0
          
          // 숫자*x 패턴 (예: 800x, 3x, -3x)
          const xMatch = val.match(/(-?\d+)\s*\*\s*x|(-?\d+)x/)
          if (xMatch) {
            const coeff = parseFloat(xMatch[1] || xMatch[2])
            termValue = coeff * x
          }
          // 숫자*y 패턴 (예: 1200y, 2y, -2y)
          else {
            const yMatch = val.match(/(-?\d+)\s*\*\s*y|(-?\d+)y/)
            if (yMatch) {
              const coeff = parseFloat(yMatch[1] || yMatch[2])
              termValue = coeff * y
            }
            // x만 있는 경우
            else if (val === 'x') {
              termValue = x
            }
            // y만 있는 경우
            else if (val === 'y') {
              termValue = y
            }
            // 숫자만 있는 경우
            else {
              const num = parseFloat(val)
              if (!isNaN(num)) {
                termValue = num
              }
            }
          }
          
          result += term.sign * termValue
        }
        
        return result
      }
      
      const leftResult = parseExpression(left)
      const rightResult = parseFloat(right)
      
      if (isNaN(leftResult) || isNaN(rightResult)) {
        return false
      }
      
      // 허용 오차 범위 내에서 비교
      const tolerance = 0.001
      return Math.abs(leftResult - rightResult) < tolerance
    } catch (e) {
      return false
    }
  }
  
  // 정확한 답과 비교
  const exactMatch1 = Math.abs(solX - correctSolution.x) < 0.001 && 
                     Math.abs(solY - correctSolution.y) < 0.001
  const exactMatch2 = Math.abs(solX - correctSolution.y) < 0.001 && 
                     Math.abs(solY - correctSolution.x) < 0.001
  
  // 사용자가 만든 방정식이 있으면 그것으로도 검증
  let equationMatch = false
  if (userEqs.length >= 2 && userEqs[0].eq && userEqs[1].eq) {
    const eq1Match = evaluateEquation(userEqs[0].eq, solX, solY)
    const eq2Match = evaluateEquation(userEqs[1].eq, solX, solY)
    equationMatch = eq1Match && eq2Match
  } else {
    // 사용자 방정식이 없으면 기본 방정식으로 검증
    const eq1Match = evaluateEquation(problem.equations[0].equation, solX, solY)
    const eq2Match = evaluateEquation(problem.equations[1].equation, solX, solY)
    equationMatch = eq1Match && eq2Match
  }
  
  // 정확한 답이면서 방정식에도 만족해야 함
  if ((exactMatch1 || exactMatch2) && equationMatch) {
    // 순서 맞춰서 저장
    if (exactMatch1) {
      currentState.userAnswers.solution = { x: solX, y: solY }
    } else {
      currentState.userAnswers.solution = { x: solY, y: solX }
      // 미지수 순서도 바꿔야 함
      const temp = currentState.userAnswers.variables[0]
      currentState.userAnswers.variables[0] = currentState.userAnswers.variables[1]
      currentState.userAnswers.variables[1] = temp
    }
    currentState.currentStep = 'step4'
    currentState.showSolution = false
    showFeedback('정답입니다! 🎊 정말 훌륭해요!', 'success')
    setTimeout(() => updateApp(), 1500)
  } else {
    // 상세한 피드백 제공
    let feedbackMessage = '❌ 답을 다시 확인해보세요!\n\n'
    
    feedbackMessage += '📚 중학교 2학년에서 배운 연립방정식 풀이를 떠올려볼까요?\n\n'
    
    // 어떤 부분이 틀렸는지 분석
    const userEqs = currentState.userAnswers.equations || []
    let eq1Text = userEqs[0]?.eq || problem.equations[0].equation
    let eq2Text = userEqs[1]?.eq || problem.equations[1].equation
    
    feedbackMessage += `💡 현재 연립방정식:\n`
    feedbackMessage += `${eq1Text}\n`
    feedbackMessage += `${eq2Text}\n\n`
    
    feedbackMessage += `입력한 답: x = ${solX}, y = ${solY}\n\n`
    
    feedbackMessage += '🔍 생각해보기:\n'
    feedbackMessage += '1. 첫 번째 방정식에 x와 y 값을 대입해보세요.\n'
    feedbackMessage += '2. 두 번째 방정식에도 x와 y 값을 대입해보세요.\n'
    feedbackMessage += '3. 두 방정식 모두 등식이 성립해야 해요!\n\n'
    
    feedbackMessage += '💡 힌트:\n'
    feedbackMessage += '- 대입법이나 가감법을 사용해서 차근차근 계산해보세요.\n'
    feedbackMessage += '- "풀이 방법 보기" 버튼을 클릭하면 풀이 과정을 볼 수 있어요.\n'
    feedbackMessage += `- 정답: x = ${problem.solution.x}, y = ${problem.solution.y}\n\n`
    
    feedbackMessage += '조금만 더 계산해보면 정답을 찾을 수 있어요! 화이팅! 💪'
    
    showDetailedFeedback(feedbackMessage, 'error')
    currentState.showSolution = true
    updateApp()
  }
}

// 유틸리티 함수들
function extractKeywords(text) {
  return text.toLowerCase().replace(/[^\w가-힣]/g, ' ').split(/\s+/).filter(w => w.length > 1)
}

function normalizeEquation(eq) {
  return eq.replace(/\s+/g, '').toLowerCase()
}

// 방정식/식 검증 함수 (전역 스코프)
function validateExpression(userExpr, correctExpr) {
  // 공백 제거 및 정규화
  const normalizedUser = userExpr.replace(/\s+/g, '').toLowerCase()
  const normalizedCorrect = correctExpr.replace(/\s+/g, '').toLowerCase()
  
  // 정확히 일치
  if (normalizedUser === normalizedCorrect) return true
  
  // 방정식인 경우 (등호 포함)
  if (normalizedCorrect.includes('=')) {
    return validateEquation(userExpr, correctExpr)
  }
  
  // 식인 경우 (예: 800x, x + y 등)
  return validateAlgebraicExpression(userExpr, correctExpr)
}

function validateEquation(userEq, correctEq) {
  // 등호로 분리
  const userParts = userEq.split('=')
  const correctParts = correctEq.split('=')
  
  if (userParts.length !== 2 || correctParts.length !== 2) return false
  
  const userLeft = userParts[0].trim()
  const userRight = userParts[1].trim()
  const correctLeft = correctParts[0].trim()
  const correctRight = correctParts[1].trim()
  
  // 양변 모두 검증
  const leftMatch = validateAlgebraicExpression(userLeft, correctLeft)
  const rightMatch = validateAlgebraicExpression(userRight, correctRight)
  
  // 좌변과 우변의 순서가 정확히 일치하는 경우
  if (leftMatch && rightMatch) return true
  
  // 순서가 바뀐 경우 체크 (예: "x = y + 5"와 "y + 5 = x"는 같은 의미)
  const swappedMatch = validateAlgebraicExpression(userLeft, correctRight) && 
                       validateAlgebraicExpression(userRight, correctLeft)
  
  return swappedMatch
}

// "보다 크다/작다" 같은 비교 관계식의 경우 순서가 중요하므로 엄격하게 검증
function validateComparisonEquation(userEq, correctEq) {
  // 등호로 분리
  const userParts = userEq.split('=')
  const correctParts = correctEq.split('=')
  
  if (userParts.length !== 2 || correctParts.length !== 2) return false
  
  const userLeft = userParts[0].trim()
  const userRight = userParts[1].trim()
  const correctLeft = correctParts[0].trim()
  const correctRight = correctParts[1].trim()
  
  // 정규화
  const userLeftNorm = userLeft.replace(/\s+/g, '').toLowerCase()
  const userRightNorm = userRight.replace(/\s+/g, '').toLowerCase()
  const correctLeftNorm = correctLeft.replace(/\s+/g, '').toLowerCase()
  const correctRightNorm = correctRight.replace(/\s+/g, '').toLowerCase()
  
  // 1. 정확히 일치하는 경우
  if (userLeftNorm === correctLeftNorm && userRightNorm === correctRightNorm) {
    return true
  }
  
  // 변수 추출 함수 (단일 변수만)
  function extractSingleVariable(expr) {
    const varMatch = expr.match(/^([xy])$/)
    return varMatch ? varMatch[1] : null
  }
  
  // 변수 추출 함수 (복잡한 식에서도)
  function extractVariables(expr) {
    const vars = []
    if (expr.includes('x')) vars.push('x')
    if (expr.includes('y')) vars.push('y')
    return vars.sort()
  }
  
  // 2. 먼저 변수 위치를 확인 (변수 위치가 바뀌면 틀림)
  const correctLeftVars = extractVariables(correctLeftNorm)
  const correctRightVars = extractVariables(correctRightNorm)
  const userLeftVars = extractVariables(userLeftNorm)
  const userRightVars = extractVariables(userRightNorm)
  
  // 좌변과 우변의 변수 집합 비교
  const correctLeftVarSet = new Set(correctLeftVars)
  const correctRightVarSet = new Set(correctRightVars)
  const userLeftVarSet = new Set(userLeftVars)
  const userRightVarSet = new Set(userRightVars)
  
  // 변수 위치가 정확히 일치하는지 확인
  const leftVarMatch = JSON.stringify([...correctLeftVarSet].sort()) === JSON.stringify([...userLeftVarSet].sort())
  const rightVarMatch = JSON.stringify([...correctRightVarSet].sort()) === JSON.stringify([...userRightVarSet].sort())
  
  // 변수 위치가 일치하는 경우에만 대수적 표현 비교
  if (leftVarMatch && rightVarMatch) {
    const leftMatch = validateAlgebraicExpression(userLeft, correctLeft)
    const rightMatch = validateAlgebraicExpression(userRight, correctRight)
    
    if (leftMatch && rightMatch) {
      return true
    }
  }
  
  // 3. "x = y + 5"와 "y + 5 = x"는 같은 의미이므로 허용
  // 하지만 "x = y + 5"와 "y = x + 5"는 다른 의미이므로 틀림
  // 정답의 좌변에 변수 하나만 있고, 우변에 변수와 상수가 있는 경우만 순서 바꿈 허용
  const correctLeftIsSingleVar = /^[xy]$/.test(correctLeftNorm)
  const correctRightHasVarAndConst = /[xy]/.test(correctRightNorm) && /\d/.test(correctRightNorm)
  
  if (correctLeftIsSingleVar && correctRightHasVarAndConst) {
    // 사용자 답이 "y + 5 = x" 형태인지 확인 (우변에 변수 하나만, 좌변에 변수+상수)
    const userRightIsSingleVar = /^[xy]$/.test(userRightNorm)
    const userLeftHasVarAndConst = /[xy]/.test(userLeftNorm) && /\d/.test(userLeftNorm)
    
    // 정답의 좌변 변수와 사용자 답의 우변 변수가 같아야 함
    const correctLeftVar = correctLeftNorm
    const userRightVar = userRightNorm
    
    if (userRightIsSingleVar && userLeftHasVarAndConst && correctLeftVar === userRightVar) {
      // 정답의 우변에 포함된 변수와 사용자 답의 좌변에 포함된 변수가 같아야 함
      const correctRightVars = extractVariables(correctRightNorm)
      const userLeftVars = extractVariables(userLeftNorm)
      
      if (correctRightVars.length === 1 && userLeftVars.length === 1 && 
          correctRightVars[0] === userLeftVars[0]) {
        // "x = y + 5"와 "y + 5 = x"는 같은 의미 (단, 좌변과 우변의 변수가 같아야 함)
        const swappedMatch = validateAlgebraicExpression(userLeft, correctRight) && 
                             validateAlgebraicExpression(userRight, correctLeft)
        return swappedMatch
      }
    }
  }
  
  // 그 외의 경우는 틀림
  return false
}

function validateAlgebraicExpression(userExpr, correctExpr) {
  // 공백 제거 및 정규화
  let user = userExpr.replace(/\s+/g, '').toLowerCase()
  let correct = correctExpr.replace(/\s+/g, '').toLowerCase()
  
  // 정확히 일치
  if (user === correct) return true
  
  // 계수와 변수 분리해서 비교
  // 예: 800x, x, x+y, 2y-3 등
  
  // x 계수 추출
  function extractCoefficient(expr, variable) {
    const regex = new RegExp(`(-?\\d+)\\s*\\*?\\s*${variable}|-?${variable}(?!\\w)`, 'g')
    const match = expr.match(regex)
    if (!match) return 0
    
    let sum = 0
    // 계수만 추출
    for (const m of match) {
      const numMatch = m.match(/(-?\d+)/)
      if (numMatch) {
        sum += parseFloat(numMatch[1])
      } else if (m.startsWith('-')) {
        sum -= 1
      } else {
        sum += 1
      }
    }
    return sum
  }
  
  // 상수 추출
  function extractConstant(expr) {
    // 변수가 없는 숫자만
    const terms = expr.split(/[+\-]/)
    let sum = 0
    for (const term of terms) {
      const trimmed = term.trim()
      if (/^-?\d+$/.test(trimmed) && !trimmed.includes('x') && !trimmed.includes('y')) {
        sum += parseFloat(trimmed)
      }
    }
    return sum
  }
  
  // x, y 계수와 상수 비교
  const userXCoeff = extractCoefficient(user, 'x')
  const userYCoeff = extractCoefficient(user, 'y')
  const userConst = extractConstant(user)
  
  const correctXCoeff = extractCoefficient(correct, 'x')
  const correctYCoeff = extractCoefficient(correct, 'y')
  const correctConst = extractConstant(correct)
  
  // 계수와 상수가 모두 일치해야 함
  return Math.abs(userXCoeff - correctXCoeff) < 0.01 &&
         Math.abs(userYCoeff - correctYCoeff) < 0.01 &&
         Math.abs(userConst - correctConst) < 0.01
}

// 방정식을 엄격하게 검증하는 함수
function validateEquationStrict(userEq, correctEq) {
  // 정규화
  const userNormalized = normalizeEquation(userEq)
  const correctNormalized = normalizeEquation(correctEq)
  
  // 정확히 일치
  if (userNormalized === correctNormalized) return true
  
  // 등호로 분리
  if (!userNormalized.includes('=') || !correctNormalized.includes('=')) {
    return false
  }
  
  const [userLeft, userRight] = userNormalized.split('=')
  const [correctLeft, correctRight] = correctNormalized.split('=')
  
  if (!userLeft || !userRight || !correctLeft || !correctRight) {
    return false
  }
  
  // 양변 모두 비교
  const leftMatch = compareAlgebraicExpressions(userLeft, correctLeft)
  const rightMatch = compareAlgebraicExpressions(userRight, correctRight)
  
  // 양변이 일치하거나 순서만 바뀐 경우
  return (leftMatch && rightMatch) || 
         (compareAlgebraicExpressions(userLeft, correctRight) && 
          compareAlgebraicExpressions(userRight, correctLeft))
}

// 대수식 비교 함수
function compareAlgebraicExpressions(expr1, expr2) {
  // 계수 추출 함수
  function extractCoefficients(expr) {
    const result = { x: 0, y: 0, constant: 0 }
    
    // x 계수 추출
    const xMatches = expr.match(/(-?\d+)\s*\*\s*x|(-?)\s*x(?!\d)/g)
    if (xMatches) {
      xMatches.forEach(m => {
        const numMatch = m.match(/(-?\d+)/)
        if (numMatch) {
          result.x += parseFloat(numMatch[1])
        } else {
          result.x += m.startsWith('-') ? -1 : 1
        }
      })
    }
    
    // y 계수 추출
    const yMatches = expr.match(/(-?\d+)\s*\*\s*y|(-?)\s*y(?!\d)/g)
    if (yMatches) {
      yMatches.forEach(m => {
        const numMatch = m.match(/(-?\d+)/)
        if (numMatch) {
          result.y += parseFloat(numMatch[1])
        } else {
          result.y += m.startsWith('-') ? -1 : 1
        }
      })
    }
    
    // 상수 추출
    const constMatches = expr.match(/(?<!x|y)(-?\d+)(?!\s*\*?\s*[xy])/g)
    if (constMatches) {
      constMatches.forEach(m => {
        result.constant += parseFloat(m)
      })
    }
    
    return result
  }
  
  const coeff1 = extractCoefficients(expr1)
  const coeff2 = extractCoefficients(expr2)
  
  // 모든 계수가 일치해야 함
  return Math.abs(coeff1.x - coeff2.x) < 0.01 &&
         Math.abs(coeff1.y - coeff2.y) < 0.01 &&
         Math.abs(coeff1.constant - coeff2.constant) < 0.01
}

function equationsMatch(eq1, eq2) {
  // 엄격한 방정식 검증 사용
  return validateEquationStrict(eq1, eq2)
}

function showFeedback(message, type) {
  // 간단한 알림 (실제로는 더 나은 UI로 구현 가능)
  const feedback = document.createElement('div')
  feedback.className = `feedback ${type}`
  feedback.textContent = message
  feedback.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 15px 20px;
    border-radius: 8px;
    background: ${type === 'success' ? '#4caf50' : '#f44336'};
    color: white;
    font-weight: bold;
    z-index: 1000;
    animation: slideIn 0.3s ease;
    max-width: 400px;
    white-space: pre-line;
  `
  document.body.appendChild(feedback)
  
  setTimeout(() => {
    feedback.style.animation = 'slideOut 0.3s ease'
    setTimeout(() => feedback.remove(), 300)
  }, 5000)
}

function showDetailedFeedback(message, type, onClose = null) {
  // 상세한 피드백을 모달 형식으로 표시
  const feedbackModal = document.createElement('div')
  feedbackModal.className = 'detailed-feedback-modal'
  feedbackModal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2000;
    animation: fadeIn 0.3s ease;
  `
  
  const feedbackContent = document.createElement('div')
  feedbackContent.className = 'detailed-feedback-content'
  feedbackContent.style.cssText = `
    background: white;
    padding: 30px;
    border-radius: 15px;
    max-width: 700px;
    max-height: 85vh;
    overflow-y: auto;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
    animation: slideUp 0.3s ease;
    border: 3px solid ${type === 'success' ? '#4caf50' : '#f44336'};
  `
  
  feedbackContent.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
      <h3 style="margin: 0; color: ${type === 'success' ? '#4caf50' : '#f44336'};">
        ${type === 'success' ? '✅ 맞았어요!' : '❌ 다시 생각해보세요!'}
      </h3>
      <button class="feedback-close-btn" style="
        background: none;
        border: none;
        font-size: 24px;
        cursor: pointer;
        color: #666;
        padding: 0;
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
      ">&times;</button>
    </div>
    <div style="
      white-space: pre-line;
      line-height: 1.8;
      color: #333;
      font-size: 1.05em;
      max-height: 60vh;
      overflow-y: auto;
      padding-right: 10px;
    ">${message}</div>
    <div style="margin-top: 25px; text-align: right;">
      <button class="btn btn-primary feedback-ok-btn" style="
        padding: 12px 25px;
        background: ${type === 'success' ? '#4caf50' : '#667eea'};
        color: white;
        border: none;
        border-radius: 8px;
        font-size: 1em;
        font-weight: 600;
        cursor: pointer;
      ">알겠어요</button>
    </div>
  `
  
  feedbackModal.appendChild(feedbackContent)
  document.body.appendChild(feedbackModal)
  
  // 닫기 버튼 이벤트
  const closeBtn = feedbackContent.querySelector('.feedback-close-btn')
  const okBtn = feedbackContent.querySelector('.feedback-ok-btn')
  const closeModal = () => {
    feedbackModal.style.animation = 'fadeOut 0.3s ease'
    setTimeout(() => {
      feedbackModal.remove()
      // 콜백 함수가 있으면 실행 (다음 단계로 진행 등)
      if (onClose && typeof onClose === 'function') {
        onClose()
      }
    }, 300)
  }
  
  closeBtn.addEventListener('click', closeModal)
  okBtn.addEventListener('click', closeModal)
  feedbackModal.addEventListener('click', (e) => {
    if (e.target === feedbackModal) closeModal()
  })
  
  // 자동 닫기 제거 - 사용자가 직접 닫을 때까지 표시
}

// KaTeX 초기화 및 자동 렌더링 설정
function initKaTeX() {
  // KaTeX가 로드될 때까지 대기
  if (typeof katex !== 'undefined' && typeof renderMathInElement !== 'undefined') {
    // DOM이 준비되면 초기 렌더링
    renderKaTeX()
  } else {
    // KaTeX가 아직 로드되지 않았으면 대기
    window.addEventListener('load', () => {
      if (typeof katex !== 'undefined' && typeof renderMathInElement !== 'undefined') {
        renderKaTeX()
      }
    })
  }
}

// 초기화
updateApp()
initKaTeX()

// CSS 애니메이션 추가
const style = document.createElement('style')
style.textContent = `
  @keyframes slideIn {
    from { transform: translateX(100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }
  @keyframes slideOut {
    from { transform: translateX(0); opacity: 1; }
    to { transform: translateX(100%); opacity: 0; }
  }
`
document.head.appendChild(style)