@session
Feature: Signing in, the account menu and what each role may open
  The site's sign-in form, its refusal, who the session is, signing out, the account menu, and the side bar and the
  settings each role sees. Accounts come from the build of the site; no scenario creates one.

  Scenario: A creator signs in and out
    Given I am not logged in
    When I log in with the "creator" user
    Then I should be logged in as "creator"
    And I should not see the sign-in form
    When I sign out
    Then I should not be logged in
    And I should see the sign-in form

  Scenario: The form refuses a wrong password
    Given I am not logged in
    When I log in as "nobody@example.com" with the password "not-the-right-one"
    Then the login should be refused with "Incorrect password"
    And I should not be logged in
    And I should see the sign-in form

  Scenario: An Admin may invite people and open the people of the organisation
    Given I am a logged in user with the "administrator" user
    When I go to the workspace home
    Then the side bar should offer "Invite users"
    And the side bar should offer "Settings"
    And the account menu should offer "Log out"
    And the settings should offer "People"

  Scenario: A creator builds but does not manage people
    Given I am a logged in user with the "creator" user
    When I go to the workspace home
    Then the side bar should not offer "Invite users"
    And the account menu should offer "Update password"
    When I open the settings
    Then the settings should offer "General"
    And the settings should not offer "People"

  Scenario: A visitor of a published app is asked to sign in, and comes back to it after
    Given I am not logged in
    When I am using the app "Orders"
    Then the app should ask to sign in
    When I log in with the "appuser" user
    Then I should be logged in as "appuser"
    And the app should show the text "Webship Orders"
