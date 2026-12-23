# BR-09 employee detail scroll

CEO screenshot showed expanded skills clipped below the modal. Reproduced at 1337×873 in the actual isolated employee page with long built-in method details: old modal body was not scrollable. The grid's overflow-hidden detail was able to shrink and clip its contents. Replaced the grid with a flex column of natural-height children, explicit scroll body, fixed header, safe-area height and keyboard-focusable content region; removed duplicate older modal sizing rules.

Regression: before fix, browser assertion failed at 1337px. After fix, same test expanded actual roles, scrolled with a wheel to the end and checked that the final skill action was within the visible scroll area and the header did not move at 1337/390/320px. Existing skill editing, employee lost-chat/rebinding, personnel card, Console HTTP and CEO workbench browser checks passed (5/5). No employee action or real chat was sent.
