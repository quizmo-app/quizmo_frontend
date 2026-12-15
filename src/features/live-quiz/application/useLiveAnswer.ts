import { useCallback, useEffect, useReducer, useRef } from 'react'
import { shuffleChoices } from '../domain/choiceOrder'
import type { StudentConnection, StudentLiveGateway } from '../domain/LiveSessionGateway'
import { initialPlayState, playReducer } from '../domain/playMachine'

/**
 * QM-19, côté étudiant : suit la séance en direct, envoie la réponse (une seule par question),
 * affiche l'accusé de réception ou le refus, puis le résultat et le score.
 */
export function useLiveAnswer(gateway: StudentLiveGateway, sessionId: string, token: string | null) {
  const [state, dispatch] = useReducer(playReducer, initialPlayState)
  const connectionRef = useRef<StudentConnection | null>(null)

  useEffect(() => {
    if (!token) return
    const connection = gateway.connect(sessionId, token, {
      onEvent: (event) => {
        // Chaque étudiant voit les choix dans son propre ordre, stable à la reconnexion.
        const shown =
          event.type === 'question-started'
            ? {
                ...event,
                question: {
                  ...event.question,
                  choices: shuffleChoices(event.question.choices, `${token}:${event.question.questionId}`),
                },
              }
            : event
        dispatch({ type: 'LIVE_EVENT', event: shown, now: performance.now() })
      },
      onStatus: (status) => dispatch({ type: 'STATUS', status }),
    })
    connectionRef.current = connection
    return () => {
      connection.close()
      connectionRef.current = null
    }
  }, [gateway, sessionId, token])

  const submit = useCallback(
    (choiceIds: string[]) => {
      if (!state.question || choiceIds.length === 0) return
      dispatch({ type: 'SUBMIT', choiceIds })
      connectionRef.current?.answer(state.question.questionId, choiceIds)
    },
    [state.question],
  )

  return {
    state,
    toggle: (choiceId: string) => dispatch({ type: 'TOGGLE', choiceId }),
    submit,
  }
}
