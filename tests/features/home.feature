@home
Feature: The workspace home and the people of the organisation
  The home of the workspace of the test app lists its apps and their status, and finds them by name; an app made in a
  scenario is removed at its end. The people of the organisation, with each one's access.

  Scenario: The home lists the test app, live
    Given I am a logged in user with the "creator" user
    When I go to the workspace home
    Then the workspace home should list the app "Orders"
    And the app "Orders" should be "Live"
    And the workspace home should not list the app "Webship test app"

  Scenario: The search of the home keeps the resources of a name
    Given I am a logged in user with the "creator" user
    When I search the workspace for "Ord"
    Then the workspace home should list "Orders, Orders"
    When I search the workspace for "nothing like it"
    Then the workspace home should list nothing

  Scenario: A new app is listed, not deployed
    Given I am a logged in user with the "creator" user
    When I create the app "Webship test listed"
    And I go to the workspace home
    Then the workspace home should list the app "Webship test listed"
    And the app "Webship test listed" should be "Not Deployed"

  Scenario: The people of the workspace and their access
    Given I am a logged in user with the "administrator" user
    When I open the people of the workspace
    Then the person "administrator" should have the access "Organisation admin"
    And the person "creator" should have the access "Creator"
    And the person "appuser" should have the access "End user: Basic"

  Scenario: The people of the organisation, their search, and an invitation's refusal
    Given I am a logged in user with the "administrator" user
    When I open the people of the organisation
    Then the people should include "appuser@example.com"
    When I search the people for "creator"
    Then the people should include "creator@example.com"
    And the people should not include "appuser@example.com"
    When I try to invite "not-an-email"
    Then the invitation should be refused
