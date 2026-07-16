// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {CooperativeRegistry} from "src/CooperativeRegistry.sol";

contract CooperativeRegistryTest is Test {
    CooperativeRegistry internal registry;

    address internal admin = makeAddr("admin");
    address internal alice = makeAddr("alice");
    address internal mallory = makeAddr("mallory");

    bytes32 internal constant ALICE_ID_HASH = keccak256("member-001:salt");

    function setUp() public {
        registry = new CooperativeRegistry(admin);
    }

    function _addAlice() internal {
        vm.prank(admin);
        registry.addMember(alice, ALICE_ID_HASH);
    }

    function test_AddMemberStoresHashStatusAndTimestamp() public {
        vm.expectEmit(true, false, false, true, address(registry));
        emit CooperativeRegistry.MemberAdded(alice, ALICE_ID_HASH);
        _addAlice();

        CooperativeRegistry.Member memory member = registry.getMember(alice);
        assertEq(member.memberIdHash, ALICE_ID_HASH);
        assertEq(uint8(member.status), uint8(CooperativeRegistry.MemberStatus.Active));
        assertEq(member.registeredAt, uint64(block.timestamp));
        assertTrue(registry.isActiveMember(alice));
    }

    function test_SuspendAndReactivateLifecycle() public {
        _addAlice();

        vm.expectEmit(true, false, false, false, address(registry));
        emit CooperativeRegistry.MemberSuspended(alice);
        vm.prank(admin);
        registry.suspendMember(alice);
        assertFalse(registry.isActiveMember(alice));

        vm.expectEmit(true, false, false, false, address(registry));
        emit CooperativeRegistry.MemberActivated(alice);
        vm.prank(admin);
        registry.activateMember(alice);
        assertTrue(registry.isActiveMember(alice));
    }

    function test_UnauthorizedCallersRevert() public {
        _addAlice();

        bytes memory unauthorized =
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, mallory);

        vm.startPrank(mallory);
        vm.expectRevert(unauthorized);
        registry.addMember(mallory, bytes32(0));
        vm.expectRevert(unauthorized);
        registry.suspendMember(alice);
        vm.expectRevert(unauthorized);
        registry.activateMember(alice);
        vm.stopPrank();
    }

    function test_DuplicateAddReverts() public {
        _addAlice();
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeRegistry.MemberAlreadyRegistered.selector, alice)
        );
        registry.addMember(alice, ALICE_ID_HASH);
    }

    function test_SuspendedMemberCannotBeReAdded() public {
        _addAlice();
        vm.startPrank(admin);
        registry.suspendMember(alice);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeRegistry.MemberAlreadyRegistered.selector, alice)
        );
        registry.addMember(alice, ALICE_ID_HASH);
        vm.stopPrank();
    }

    function test_ZeroAddressRejected() public {
        vm.prank(admin);
        vm.expectRevert(CooperativeRegistry.ZeroAddress.selector);
        registry.addMember(address(0), bytes32(0));
    }

    function test_SuspendNonMemberReverts() public {
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeRegistry.MemberNotRegistered.selector, alice)
        );
        registry.suspendMember(alice);
    }

    function test_ActivateNonMemberReverts() public {
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeRegistry.MemberNotRegistered.selector, alice)
        );
        registry.activateMember(alice);
    }

    function test_SuspendAlreadySuspendedReverts() public {
        _addAlice();
        vm.startPrank(admin);
        registry.suspendMember(alice);
        vm.expectRevert(abi.encodeWithSelector(CooperativeRegistry.MemberNotActive.selector, alice));
        registry.suspendMember(alice);
        vm.stopPrank();
    }

    function test_ActivateAlreadyActiveReverts() public {
        _addAlice();
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeRegistry.MemberNotSuspended.selector, alice)
        );
        registry.activateMember(alice);
    }

    function test_IsActiveMemberTruthTable() public {
        // None
        assertFalse(registry.isActiveMember(alice));
        // Active
        _addAlice();
        assertTrue(registry.isActiveMember(alice));
        // Suspended
        vm.prank(admin);
        registry.suspendMember(alice);
        assertFalse(registry.isActiveMember(alice));
    }
}
