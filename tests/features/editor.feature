@editor
Feature: The app builder
  A creator makes an app in the workspace, adds a screen and a component, sets its settings and an action, sets the
  app live, publishes the workspace and uses the live app. The app is removed at the end of the scenario.

  Scenario: A creator builds a button that greets, and publishes it
    Given I am a logged in user with the "creator" user
    When I create the app "Webship test greeter"
    Then the app should have the screen "/"
    And the preview should show "Your screen is empty"
    When I add the "Button" component to the screen
    Then the screen should have the component "New Button"
    When I name the component "SayHello"
    And I set the "Text" setting to "Say hello"
    Then the "Text" setting should be "Say hello"
    And the screen should have the component "SayHello"
    And the preview should show "Say hello"
    And "On click" should have 0 actions
    When I make "On click" show the notification "Hello Webship"
    Then "On click" should have 1 action
    And the app should not be live
    When I set the app live
    Then the app should be live
    And the workspace should be published
    When I open the live app
    And I press the app button "Say hello"
    Then the app should show the notification "Hello Webship"

  Scenario: A creator adds a screen and a heading to it
    Given I am a logged in user with the "creator" user
    When I create the app "Webship test screens"
    And I add the screen "/help"
    Then the app should have the screen "/help"
    And the app should not have the screen "/contact"
    When I add the "Text" component to the screen
    And I set the "Text" setting to "How to order"
    Then the preview should show "How to order"
    When I publish the workspace
    Then the workspace should be published
