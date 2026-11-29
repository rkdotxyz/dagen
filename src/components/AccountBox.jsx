/*
  AccountBox.jsx — signing in, at the bottom of the rail.

  One Google sign-in does both jobs: it saves your planner to your
  account (Supabase) and connects Google Calendar. One Sign out ends both.

  What it says, so "where are my tasks kept?" is answered at a glance:
    not set up    Saved on this device only (no Supabase keys)
    signed out    Saved on this device only, and "Sign in with Google"
    signed in     your email, Saved to your account, the calendar's state
                  (Google's permission lasts about an hour, so after that
                  it offers Reconnect), and Sign out

  On a phone the rail's bottom is hidden, so Areas and settings shows
  this box too.
*/

import { Button } from '@/components/ui/button'

function AccountBox({ isConfigured, session, calendarConnected, syncing, sending, failures, onSignIn, onSignOut }) {
  if (!isConfigured) {
    return (
      <div className="account-box">
        <p className="meta">Saved on this device only.</p>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="account-box">
        <p className="meta">Saved on this device only.</p>
        <Button size="sm" variant="outline" className="w-full" onClick={onSignIn}>
          Sign in with Google
        </Button>
        <p className="meta">Saves your planner to your account and connects Google Calendar.</p>
      </div>
    )
  }

  let calendarLine = 'Google Calendar connected'
  if (!calendarConnected) calendarLine = 'Google Calendar needs reconnecting'
  else if (failures > 0) calendarLine = `⚠ ${failures} change${failures === 1 ? '' : 's'} not sent to Google Calendar`
  else if (sending) calendarLine = 'Sending to Google Calendar…'
  const needsReconnect = !calendarConnected || failures > 0

  return (
    <div className="account-box">
      {/* Optional chaining (?.): no user or no email gives undefined, not an error. */}
      <p className="account-email">{session.user?.email}</p>
      <p className="meta">{syncing ? 'Saving…' : 'Saved to your account'}</p>
      <p className={needsReconnect ? 'meta clash-note' : 'meta'}>{calendarLine}</p>
      <div className="account-actions">
        {needsReconnect && (
          <Button size="sm" variant="outline" onClick={onSignIn}>
            Reconnect
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onSignOut}>
          Sign out
        </Button>
      </div>
    </div>
  )
}

export default AccountBox
